# Road network for the route planning: OSRM on foot (port 5000) and by car (port 5001),
# for a small area only (OSRM_BBOX), so it needs little memory. See entrypoint.sh.
FROM ghcr.io/project-osrm/osrm-backend:v26.11.0-debian AS runner
USER root
RUN apt-get update && apt-get install -y --no-install-recommends bash ca-certificates curl && rm -rf /var/lib/apt/lists/*
COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN sed -i 's/\r$//' /usr/local/bin/entrypoint.sh && chmod +x /usr/local/bin/entrypoint.sh \
  && mkdir -p /data && chown 1000:1000 /data
USER 1000:1000
VOLUME /data
EXPOSE 5000 5001
HEALTHCHECK --interval=10s --timeout=3s --start-period=300s \
  CMD curl -fs http://127.0.0.1:5000/nearest/v1/foot/8,47 > /dev/null && curl -fs http://127.0.0.1:5001/nearest/v1/driving/8,47 > /dev/null || exit 1
ENTRYPOINT ["entrypoint.sh"]
