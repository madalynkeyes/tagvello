"""AWS Lambda entry point for the API (template.yaml: Handler app.lambda_api.handler).

Mangum turns each API Gateway event into a normal ASGI request for FastAPI, so the
same app runs locally under uvicorn and in the cloud on Lambda.
"""

from mangum import Mangum

from app.main import app

handler = Mangum(app, lifespan="off")
