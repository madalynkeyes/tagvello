import base64
import os
from pathlib import Path
import sys
import time
from cryptography.hazmat.primitives import hashes, serialization
from cryptography.hazmat.primitives.asymmetric import padding
from dotenv import load_dotenv

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))
load_dotenv(Path(__file__).resolve().parents[2] / ".env")


CONSUMER_ID = os.environ["WALMART_CONSUMER_ID"]
KEY_VERSION = "1"
PRIVATE_KEY_PATH = os.environ["WALMART_PRIVATE_KEY_PATH"]

# 1. Generate current Unix epoch timestamp in milliseconds (13 digits)
timestamp = str(int(time.time() * 1000))

# 2. Construct the exact string to sign (must end with \n)
string_to_sign = f"{CONSUMER_ID}\n{timestamp}\n{KEY_VERSION}\n".encode("utf-8")

# 3. Load private key and sign with RSA-SHA256
with open(PRIVATE_KEY_PATH, "rb") as f:
    private_key = serialization.load_pem_private_key(f.read(), password=None)

signature = base64.b64encode(
    private_key.sign(string_to_sign, padding.PKCS1v15(), hashes.SHA256())
).decode("utf-8")

print("WM_CONSUMER.INTIMESTAMP:\n", timestamp)
print("\nWM_SEC.AUTH_SIGNATURE:\n", signature)