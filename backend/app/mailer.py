"""Sending email through Amazon SES (Simple Email Service).

    from app.mailer import send_email
    send_email("you@gmail.com", "Price drop!", "Cheddar is $8.49 at Orem Smith's")

On Lambda, the worker's IAM role (template.yaml: SESCrudPolicy) gives it permission
to send. Locally, boto3 uses the same credentials as the AWS CLI (`aws configure`).

While the AWS account is in the SES sandbox, mail can only go TO verified addresses,
which is fine for the demo: ALERT_EMAIL is both the sender and the only recipient.
"""

import os

import boto3

_ses = None


def _client():
    """One SES client, created the first time it's needed and then reused."""
    global _ses
    if _ses is None:
        _ses = boto3.client("sesv2", region_name=os.getenv("AWS_REGION", "us-west-2"))
    return _ses


def send_email(to: str, subject: str, body: str) -> str:
    """Send a plain-text email from ALERT_EMAIL. Returns SES's message id.

    Raises an exception if SES refuses (for example, an unverified address),
    so the caller can mark the notification as failed and save the error.
    """
    response = _client().send_email(
        FromEmailAddress=os.environ["ALERT_EMAIL"],
        Destination={"ToAddresses": [to]},
        Content={
            "Simple": {
                "Subject": {"Data": subject},
                "Body": {"Text": {"Data": body}},
            }
        },
    )
    return response["MessageId"]
