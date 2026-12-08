"""Send a single admin login code received on stdin."""
import os
import smtplib
import ssl
import sys
from email.message import EmailMessage

code = sys.stdin.read(16)
if len(code) != 8 or not code.isascii() or not code.isdecimal():
    raise SystemExit(1)
message = EmailMessage()
message["From"] = os.environ["PIX_MAIL_FROM"]
message["To"] = "pixfilmss@gmail.com"
message["Subject"] = "PIX Films admin sign-in"
message.set_content(f"Your sign-in code is {code}. It expires in ten minutes. "
                    "If you did not request this code, you can ignore this email.")
with smtplib.SMTP_SSL(os.environ["PIX_SMTP_HOST"], int(os.environ.get("PIX_SMTP_PORT", "465")),
                      context=ssl.create_default_context(), timeout=10) as smtp:
    if os.environ.get("PIX_SMTP_USER"):
        smtp.login(os.environ["PIX_SMTP_USER"], os.environ["PIX_SMTP_PASSWORD"])
    smtp.send_message(message)
