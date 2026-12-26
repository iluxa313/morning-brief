"""One explicit send. No implicit retries on ambiguous transport errors."""
import getpass
import http.client
import json
import os
import re
import secrets
import sys
import warnings


def telegram(token, method, data):
    if not re.fullmatch(r"[0-9]+:[A-Za-z0-9_-]+", token):
        raise ValueError("Проверьте формат токена BotFather.")
    client = http.client.HTTPSConnection("api.telegram.org", timeout=15)
    try:
        client.request("POST", f"/bot{token}/{method}", json.dumps(data).encode(),
                       {"Content-Type": "application/json"})
        response = client.getresponse()
        body = json.load(response)
        if response.status != 200 or not body.get("ok"):
            hint = {401: "Проверьте токен.", 403: "Разрешите боту писать в чат.",
                    409: "Нужен отдельный бот без webhook или второго процесса.",
                    429: "Достигнут лимит. Подождите."}
            raise RuntimeError(f"Telegram HTTP {response.status}. " +
                               hint.get(response.status, "Проверьте настройки бота и чата."))
        return body["result"]
    except (OSError, http.client.HTTPException, ValueError, KeyError, AttributeError):
        raise RuntimeError("Нет подтверждения Telegram. Проверьте чат перед повтором.") from None
    finally:
        client.close()


def pair(token):
    username = telegram(token, "getMe", {})["username"]
    code = secrets.token_hex(4)
    input(f"Отправьте боту @{username} в личном чате сообщение {code} и нажмите Enter здесь. ")
    updates = telegram(token, "getUpdates", {"timeout": 3})
    for update in reversed(updates):
        msg = update.get("message", {})
        chat = msg.get("chat", {})
        if chat.get("type") == "private" and msg.get("text") == code:
            return chat["id"]
    raise RuntimeError("Код не найден. Используйте нового тестового бота или TELEGRAM_CHAT_ID.")


def send(text):
    token = os.getenv("TELEGRAM_BOT_TOKEN")
    if not token:
        if not sys.stdin.isatty():
            raise ValueError("Для скрытого ввода токена нужен терминал.")
        with warnings.catch_warnings():
            warnings.simplefilter("error", getpass.GetPassWarning)
            try:
                token = getpass.getpass("Токен бота (ввод скрыт): ").strip()
            except getpass.GetPassWarning:
                raise RuntimeError("Терминал не поддерживает скрытый ввод.") from None
    chat = os.getenv("TELEGRAM_CHAT_ID")
    if chat and not re.fullmatch(r"-?\d+", chat):
        raise ValueError("TELEGRAM_CHAT_ID должен быть числом.")
    chat = int(chat) if chat else pair(token)
    result = telegram(token, "sendMessage", {"chat_id": chat, "text": text})
    if result.get("chat", {}).get("id") != chat or not result.get("message_id"):
        raise RuntimeError("Не удалось подтвердить доставку. Проверьте чат.")
    return result["message_id"]
