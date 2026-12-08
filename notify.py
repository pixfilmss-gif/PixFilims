"""Deliver pending PIX Films inquiries using the studio's SMTP account."""
from contextlib import closing
import os
import smtplib
import sqlite3
import ssl
import time
import uuid
from email.message import EmailMessage
from email.utils import parseaddr
from pathlib import Path


def deliver():
    host = os.environ["PIX_SMTP_HOST"]
    sender = os.environ["PIX_MAIL_FROM"]
    destination = os.environ.get("PIX_MAIL_TO", "pixfilmss@gmail.com")
    directory = Path(os.environ.get("PIX_DATA", Path(__file__).parent / "private"))
    with closing(sqlite3.connect(directory / "inquiries.sqlite", timeout=40)) as db:
        db.row_factory = sqlite3.Row
        db.execute("CREATE TABLE IF NOT EXISTS notifications (id TEXT PRIMARY KEY, sent TEXT DEFAULT CURRENT_TIMESTAMP)")
        db.execute("""CREATE TABLE IF NOT EXISTS mail_claims (
                      id TEXT PRIMARY KEY, token TEXT NOT NULL, available INTEGER NOT NULL)""")
        failures = 0
        while True:
            token = str(uuid.uuid4())
            now = int(time.time())
            db.execute("BEGIN IMMEDIATE")
            row = db.execute("""SELECT i.* FROM inquiries i
                                LEFT JOIN notifications n ON n.id=i.id
                                LEFT JOIN mail_claims c ON c.id=i.id
                                WHERE n.id IS NULL AND (c.id IS NULL OR c.available <= ?)
                                ORDER BY i.received, i.id LIMIT 1""", (now,)).fetchone()
            if row is None:
                db.commit()
                break
            db.execute("INSERT OR REPLACE INTO mail_claims VALUES (?, ?, ?)",
                       (row["id"], token, now + 900))
            db.commit()
            try:
                msg = EmailMessage()
                msg["From"], msg["To"] = sender, destination
                msg["Reply-To"] = row["email"]
                msg["Subject"] = "PIX Films project inquiry"
                domain = parseaddr(sender)[1].split("@")[-1]
                msg["Message-ID"] = f"<{row['id']}@{domain}>"
                msg.set_content("\n".join(f"{key.title()}: {row[key]}" for key in
                                         ("name", "email", "phone", "type", "details")))
                with smtplib.SMTP_SSL(host, int(os.environ.get("PIX_SMTP_PORT", "465")),
                                      context=ssl.create_default_context(), timeout=10) as smtp:
                    if os.environ.get("PIX_SMTP_USER"):
                        smtp.login(os.environ["PIX_SMTP_USER"], os.environ["PIX_SMTP_PASSWORD"])
                    smtp.send_message(msg)
            except (OSError, smtplib.SMTPException, ValueError):
                failures += 1
                db.execute("UPDATE mail_claims SET available=? WHERE id=? AND token=?",
                           (int(time.time()) + 300, row["id"], token))
                db.commit()
                continue
            db.execute("INSERT OR IGNORE INTO notifications(id) VALUES (?)", (row["id"],))
            db.execute("DELETE FROM mail_claims WHERE id=? AND token=?", (row["id"], token))
            db.commit()
        if failures:
            raise RuntimeError(f"{failures} notification(s) deferred; check the SMTP service.")


if __name__ == "__main__":
    deliver()

