#!/usr/bin/env python3
"""
Phase 4: Lightweight Applied ML Trainer for Placement Probability & Expected CTC
Trains interpretable scikit-learn pipelines on data/mart_exports/mart_student_360.csv
and saves artifacts under ml/artifacts/ for instant dashboard inference.
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path
from typing import Any

import joblib
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.impute import SimpleImputer
from sklearn.linear_model import LogisticRegression, Ridge
from sklearn.metrics import (
    accuracy_score,
    f1_score,
    mean_absolute_error,
    precision_score,
    r2_score,
    recall_score,
    roc_auc_score,
)
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

NUMERIC_FEATURES = [
    "current_cgpa",
    "overall_attendance_pct",
    "active_backlogs",
    "cleared_backlogs",
    "entry_exam_percentile",
    "scholarship_flag_num",
]

CATEGORICAL_FEATURES = [
    "department_code",
    "program_code",
    "admission_type",
]


def build_preprocessor() -> ColumnTransformer:
    """Create column transformer with median imputation, scaling, and one-hot encoding."""
    num_pipe = Pipeline([
        ("imputer", SimpleImputer(strategy="median")),
        ("scaler", StandardScaler()),
    ])
    cat_pipe = Pipeline([
        ("imputer", SimpleImputer(strategy="most_frequent")),
        ("ohe", OneHotEncoder(handle_unknown="ignore")),
    ])
    return ColumnTransformer([
        ("num", num_pipe, NUMERIC_FEATURES),
        ("cat", cat_pipe, CATEGORICAL_FEATURES),
    ])


def prepare_features(df: pd.DataFrame) -> pd.DataFrame:
    """Normalize numeric and boolean fields consistently for training and inference."""
    out = df.copy()
    for col in ("current_cgpa", "overall_attendance_pct", "active_backlogs", "cleared_backlogs", "entry_exam_percentile"):
        out[col] = pd.to_numeric(out[col], errors="coerce")
    out["scholarship_flag_num"] = out["scholarship_flag"].astype(str).str.lower().eq("true").astype(int)
    for col in CATEGORICAL_FEATURES:
        out[col] = out[col].fillna("UNKNOWN").astype(str).str.strip().str.upper()
    return out


def extract_top_coefficients(pipeline: Pipeline, top_n: int = 10) -> list[dict[str, Any]]:
    """Extract sorted feature weights from a fitted linear/logistic pipeline."""
    pre: ColumnTransformer = pipeline.named_steps["preprocessor"]
    model = pipeline.named_steps["model"]
    feature_names = list(pre.get_feature_names_out())
    coefs = np.ravel(model.coef_)
    pairs = sorted(
        zip(feature_names, coefs),
        key=lambda x: abs(float(x[1])),
        reverse=True,
    )[:top_n]
    return [
        {
            "feature": name.replace("num__", "").replace("cat__", ""),
            "coefficient": round(float(coef), 4),
        }
        for name, coef in pairs
    ]


def train_and_evaluate(input_csv: Path, artifacts_dir: Path, seed: int = 42) -> dict[str, Any]:
    if not input_csv.exists():
        raise FileNotFoundError(f"Missing mart export CSV: {input_csv}")

    raw_df = pd.read_csv(input_csv)
    df = prepare_features(raw_df)

    # 1. Placement Probability Classifier (exclude voluntary opt-outs & higher studies)
    clf_df = df[df["placement_status"].isin(["PLACED", "UNPLACED", "NOT_ELIGIBLE"])].copy()
    clf_df["target_placed"] = (clf_df["placement_status"] == "PLACED").astype(int)

    X_clf = clf_df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y_clf = clf_df["target_placed"]

    X_tr, X_te, y_tr, y_te = train_test_split(
        X_clf, y_clf, test_size=0.20, random_state=seed, stratify=y_clf
    )

    clf_pipeline = Pipeline([
        ("preprocessor", build_preprocessor()),
        ("model", LogisticRegression(max_iter=1000, random_state=seed)),
    ])
    clf_pipeline.fit(X_tr, y_tr)

    y_prob = clf_pipeline.predict_proba(X_te)[:, 1]
    y_pred = (y_prob >= 0.50).astype(int)

    clf_metrics = {
        "train_rows": int(len(X_tr)),
        "test_rows": int(len(X_te)),
        "placed_rate_pct": round(float(100.0 * y_clf.mean()), 2),
        "roc_auc": round(float(roc_auc_score(y_te, y_prob)), 4),
        "accuracy": round(float(accuracy_score(y_te, y_pred)), 4),
        "precision": round(float(precision_score(y_te, y_pred, zero_division=0)), 4),
        "recall": round(float(recall_score(y_te, y_pred, zero_division=0)), 4),
        "f1_score": round(float(f1_score(y_te, y_pred, zero_division=0)), 4),
        "top_drivers": extract_top_coefficients(clf_pipeline, top_n=12),
    }

    # 2. Expected Accepted CTC Regressor (trained on PLACED students)
    reg_df = df[df["placement_status"] == "PLACED"].copy()
    reg_df["accepted_ctc_lpa"] = pd.to_numeric(reg_df["accepted_ctc_lpa"], errors="coerce")
    reg_df = reg_df.dropna(subset=["accepted_ctc_lpa"])

    X_reg = reg_df[NUMERIC_FEATURES + CATEGORICAL_FEATURES]
    y_reg = reg_df["accepted_ctc_lpa"]

    Xr_tr, Xr_te, yr_tr, yr_te = train_test_split(X_reg, y_reg, test_size=0.20, random_state=seed)
    reg_pipeline = Pipeline([
        ("preprocessor", build_preprocessor()),
        ("model", Ridge(alpha=1.0, random_state=seed)),
    ])
    reg_pipeline.fit(Xr_tr, yr_tr)
    yr_pred = reg_pipeline.predict(Xr_te)

    reg_metrics = {
        "train_rows": int(len(Xr_tr)),
        "test_rows": int(len(Xr_te)),
        "mae_lpa": round(float(mean_absolute_error(yr_te, yr_pred)), 3),
        "r2_score": round(float(r2_score(yr_te, yr_pred)), 4),
        "top_drivers": extract_top_coefficients(reg_pipeline, top_n=10),
    }

    # Reference option lists for UI Simulator defaults
    metadata = {
        "departments": sorted(df["department_code"].unique().tolist()),
        "programs": sorted(df["program_code"].unique().tolist()),
        "admission_types": sorted(df["admission_type"].unique().tolist()),
        "feature_columns": NUMERIC_FEATURES + CATEGORICAL_FEATURES,
    }

    artifacts_dir.mkdir(parents=True, exist_ok=True)
    bundle = {
        "placement_classifier": clf_pipeline,
        "ctc_regressor": reg_pipeline,
        "metadata": metadata,
    }
    bundle_path = artifacts_dir / "placement_risk_bundle.joblib"
    joblib.dump(bundle, bundle_path)

    metrics_payload = {
        "placement_classifier": clf_metrics,
        "ctc_regressor": reg_metrics,
        "metadata": metadata,
        "bundle_path": str(bundle_path),
    }
    metrics_path = artifacts_dir / "model_metrics.json"
    metrics_path.write_text(json.dumps(metrics_payload, indent=2), encoding="utf-8")

    print("=== ML Training Complete ===")
    print(f"Placement Classifier -> ROC-AUC: {clf_metrics['roc_auc']}, Accuracy: {clf_metrics['accuracy']}, F1: {clf_metrics['f1_score']}")
    print(f"CTC Regressor        -> MAE: {reg_metrics['mae_lpa']} LPA, R2: {reg_metrics['r2_score']}")
    print(f"Artifacts saved to   -> {artifacts_dir}")
    return metrics_payload


def main() -> None:
    project_root = Path(__file__).resolve().parent.parent
    parser = argparse.ArgumentParser(description="Train placement probability & expected CTC models.")
    parser.add_argument(
        "--input-csv",
        type=Path,
        default=project_root / "data" / "mart_exports" / "mart_student_360.csv",
        help="Path to mart_student_360.csv",
    )
    parser.add_argument(
        "--artifacts-dir",
        type=Path,
        default=project_root / "ml" / "artifacts",
        help="Directory to save model bundle and metrics JSON",
    )
    parser.add_argument("--seed", type=int, default=42)
    args = parser.parse_args()
    train_and_evaluate(args.input_csv, args.artifacts_dir, args.seed)


if __name__ == "__main__":
    main()
