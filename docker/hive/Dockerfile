FROM apache/hive:4.0.1

USER root
RUN sed -i '/bullseye-security/d' /etc/apt/sources.list \
    && apt-get update \
    && apt-get install -y --no-install-recommends python3 \
    && rm -rf /var/lib/apt/lists/*
ADD https://jdbc.postgresql.org/download/postgresql-42.7.5.jar /opt/hive/lib/postgresql-42.7.5.jar
RUN chmod 644 /opt/hive/lib/postgresql-42.7.5.jar
USER hive