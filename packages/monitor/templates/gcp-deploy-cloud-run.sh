#!/usr/bin/env bash
# Deploys the scheduled monitors to Google Cloud Run (F48, M16). Written by `stainlex monitor init --target
# gcp-cloud-run` (stainlex __STAINLEX_VERSION__) to `deploy-cloud-run.sh`; edit it freely, `init` never overwrites it.
#
# Run it from the directory that holds `monitors/`, `service.yaml` and `Dockerfile.cloud-run`, signed in with
# `gcloud auth login`, with docker running and the `stainlex-monitor` image built (see Dockerfile.cloud-run). The
# project needs the Cloud Run, Cloud Scheduler, Secret Manager, Artifact Registry and Cloud Storage APIs enabled.
# You run it with your own credentials; stainlex never runs it, holds a credential or hosts a runner.
#
# Each environment name the checks read is a Secret Manager secret of the same name (a secret id may hold letters,
# digits, `_` and `-`). To store a value, export the variable of that name in your shell before running the script:
# it is piped to Secret Manager and never printed. Leave it unset to keep the stored version. The service refuses to
# start while a secret has no version.
#
# UNCONFIRMED, not pinned to a provider page (raw 12):
# - G17: that `roles/storage.objectUser` carries every permission the state and report stores use (read, write,
#   delete, list objects), and the `gcloud storage buckets create` and `add-iam-policy-binding` flags.
# - G19: `gcloud scheduler jobs update http` taking the flags of `create http`, `--time-zone`, the Secret Manager
#   `secrets create` and `versions add` flags, and `gcloud run services replace`.
set -eu

# Set these before the first run.
PROJECT_ID="your-project-id"
REGION="us-central1"
SERVICE_NAME="stainlex-monitor"
REPOSITORY="stainlex"
BUCKET_NAME="your-project-id-stainlex-monitor"
RUN_ACCOUNT_NAME="stainlex-monitor-run"
SCHEDULER_ACCOUNT_NAME="stainlex-monitor-scheduler"
SCHEDULER_JOB_NAME="stainlex-monitor"

RUN_ACCOUNT_EMAIL="${RUN_ACCOUNT_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
SCHEDULER_ACCOUNT_EMAIL="${SCHEDULER_ACCOUNT_NAME}@${PROJECT_ID}.iam.gserviceaccount.com"
IMAGE_URL="${REGION}-docker.pkg.dev/${PROJECT_ID}/${REPOSITORY}/${SERVICE_NAME}:__STAINLEX_VERSION__"

# Creates a secret when it does not exist and, when a value is given, stores it as a new version. The value goes to
# gcloud on stdin and is never printed.
ensure_secret() {
  secret_id="$1"
  secret_value="$2"
  if ! gcloud secrets describe "${secret_id}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    gcloud secrets create "${secret_id}" --project="${PROJECT_ID}" --replication-policy=automatic
  fi
  if [ -n "${secret_value}" ]; then
    printf '%s' "${secret_value}" | gcloud secrets versions add "${secret_id}" --project="${PROJECT_ID}" --data-file=-
  fi
}

# Creates a service account when it does not exist.
ensure_service_account() {
  if ! gcloud iam service-accounts describe "$1@${PROJECT_ID}.iam.gserviceaccount.com" --project="${PROJECT_ID}" >/dev/null 2>&1; then
    gcloud iam service-accounts create "$1" --project="${PROJECT_ID}"
  fi
}

ensure_service_account "${RUN_ACCOUNT_NAME}"
ensure_service_account "${SCHEDULER_ACCOUNT_NAME}"

# The bucket holds the state and the run reports. The run account may use the objects of this one bucket and nothing
# else: `roles/storage.objectUser` reads, writes, deletes and lists objects, and cannot change the bucket itself.
if ! gcloud storage buckets describe "gs://${BUCKET_NAME}" --project="${PROJECT_ID}" >/dev/null 2>&1; then
  gcloud storage buckets create "gs://${BUCKET_NAME}" --project="${PROJECT_ID}" --location="${REGION}" \
    --uniform-bucket-level-access --public-access-prevention
fi
gcloud storage buckets add-iam-policy-binding "gs://${BUCKET_NAME}" \
  --member="serviceAccount:${RUN_ACCOUNT_EMAIL}" --role=roles/storage.objectUser

# __ENVIRONMENT_NAMES_BEGIN__
ensure_secret __ENVIRONMENT_NAME__ "${__ENVIRONMENT_NAME__:-}"
gcloud secrets add-iam-policy-binding __ENVIRONMENT_NAME__ --project="${PROJECT_ID}" \
  --member="serviceAccount:${RUN_ACCOUNT_EMAIL}" --role=roles/secretmanager.secretAccessor
# __ENVIRONMENT_NAMES_END__

# Build and push the image.
if ! gcloud artifacts repositories describe "${REPOSITORY}" --project="${PROJECT_ID}" --location="${REGION}" >/dev/null 2>&1; then
  gcloud artifacts repositories create "${REPOSITORY}" --project="${PROJECT_ID}" --location="${REGION}" --repository-format=docker
fi
gcloud auth configure-docker "${REGION}-docker.pkg.dev" --quiet
docker build --platform=linux/amd64 -f Dockerfile.cloud-run -t "${IMAGE_URL}" .
docker push "${IMAGE_URL}"

# Deploy a filled copy of service.yaml. The service is private: no one is granted the invoker role here except the
# scheduler's account below, and `gcloud run services replace` does not make a service public.
rendered_service="$(mktemp)"
trap 'rm -f "${rendered_service}"' EXIT
sed -e "s|IMAGE_URL|${IMAGE_URL}|g" \
  -e "s|SERVICE_NAME|${SERVICE_NAME}|g" \
  -e "s|SERVICE_ACCOUNT_EMAIL|${RUN_ACCOUNT_EMAIL}|g" \
  -e "s|BUCKET_NAME|${BUCKET_NAME}|g" service.yaml >"${rendered_service}"
gcloud run services replace "${rendered_service}" --project="${PROJECT_ID}" --region="${REGION}"

# Only the scheduler's account may call the service.
gcloud run services add-iam-policy-binding "${SERVICE_NAME}" --project="${PROJECT_ID}" --region="${REGION}" \
  --member="serviceAccount:${SCHEDULER_ACCOUNT_EMAIL}" --role=roles/run.invoker

service_url="$(gcloud run services describe "${SERVICE_NAME}" --project="${PROJECT_ID}" --region="${REGION}" --format='value(status.url)')"

# The job calls the service every minute, UTC, with an OIDC token for the service URL. Keep --max-retry-attempts at
# 0 (the default; raw 12 G19): `monitor serve` answers 500 when a run fails, and a retry would run the failed
# monitors a second time at once and report them twice. Raising it is a mistake.
if gcloud scheduler jobs describe "${SCHEDULER_JOB_NAME}" --project="${PROJECT_ID}" --location="${REGION}" >/dev/null 2>&1; then
  scheduler_verb=update
else
  scheduler_verb=create
fi
gcloud scheduler jobs "${scheduler_verb}" http "${SCHEDULER_JOB_NAME}" --project="${PROJECT_ID}" --location="${REGION}" \
  --schedule="* * * * *" --time-zone=UTC --uri="${service_url}/run" --http-method=POST \
  --oidc-service-account-email="${SCHEDULER_ACCOUNT_EMAIL}" --oidc-token-audience="${service_url}" \
  --max-retry-attempts=0
