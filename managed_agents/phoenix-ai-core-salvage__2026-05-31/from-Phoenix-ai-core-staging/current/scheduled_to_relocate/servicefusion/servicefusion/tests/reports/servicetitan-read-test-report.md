# Service Fusion Read Test - Report
**Date:** 2025-12-26
**Status:** FAIL (Auth error)

## Results
- list_customers: NOT RUN (auth failed: invalid_client from token endpoint)
- list_jobs: NOT RUN (auth failed)
- technicians: NOT RUN (auth failed)
- services: NOT RUN (auth failed)

## Issues Found
- Unable to obtain Service Fusion access token using Key Vault secrets (phoenixaaivault). Client credentials rejected with `invalid_client`.

## Conclusion
Service Fusion reads could not be executed because authentication failed. Confirm client ID/secret/app key in Key Vault and retry.
