#!/usr/bin/env python3
"""AI helper bridge.
Modes (sent in JSON over stdin):
  - chat (default): {session_id, system_message, history[], user_message, model}
  - suggest: {mode:"suggest", category, location, existing[], count, model}
Outputs JSON: {response: "..."} for chat, {suggestions: [...]} for suggest.
"""
import sys, os, json, asyncio, re
from dotenv import load_dotenv

load_dotenv('/app/.env')

from emergentintegrations.llm.chat import LlmChat, UserMessage


def build_chat_payload(data):
    session_id = data.get('session_id', 'default')
    system_message = data.get('system_message', 'You are a helpful concierge.')
    history = data.get('history', [])
    user_message = data.get('user_message', '')
    model = data.get('model', 'gpt-5')

    full_system = system_message
    if history:
        convo = '\n\nRecent conversation so far:\n' + '\n'.join(
            [f"{m['role'].capitalize()}: {m['content']}" for m in history[-10:]]
        )
        full_system = system_message + convo
    return session_id, full_system, user_message, model


async def run_chat(api_key, data):
    session_id, full_system, user_message, model = build_chat_payload(data)
    chat = LlmChat(api_key=api_key, session_id=session_id, system_message=full_system).with_model('openai', model)
    resp = await chat.send_message(UserMessage(text=user_message))
    print(json.dumps({"response": str(resp)}))


def extract_json_array(text):
    # Try to find a JSON array in the text (LLM may wrap in markdown)
    m = re.search(r'\[\s*{[\s\S]*?}\s*\]', text)
    if m:
        try:
            return json.loads(m.group(0))
        except Exception:
            pass
    # Fallback: try to parse whole text
    try:
        return json.loads(text)
    except Exception:
        return None


async def run_suggest(api_key, data):
    category = data.get('category', 'restaurants')
    location = data.get('location', '')
    existing = data.get('existing', [])
    count = int(data.get('count', 5))
    model = data.get('model', 'gpt-5')
    session_id = f"suggest-{category}"

    existing_text = ', '.join(existing[:20]) if existing else 'none'
    system = (
        "You are a local travel expert. Recommend authentic, well-loved local places. "
        "Respond ONLY with a valid JSON array, no extra text. Each object has keys: "
        '"name" (string), "description" (1-2 sentence string), "address" (string, real if possible, else empty), '
        '"rating" (number 4.0-5.0). No markdown.'
    )
    user = (
        f"Suggest {count} {category} near {location or 'this area'}. "
        f"Avoid duplicating these: {existing_text}. "
        f"Prefer iconic, beloved local spots over tourist traps. "
        f"Return ONLY a JSON array."
    )

    chat = LlmChat(api_key=api_key, session_id=session_id, system_message=system).with_model('openai', model)
    resp = await chat.send_message(UserMessage(text=user))
    text = str(resp)
    parsed = extract_json_array(text) or []
    # Normalize
    normalized = []
    for item in parsed[:count]:
        if not isinstance(item, dict):
            continue
        normalized.append({
            'name': str(item.get('name', '')).strip(),
            'description': str(item.get('description', '')).strip(),
            'address': str(item.get('address', '')).strip(),
            'rating': float(item.get('rating', 4.5)) if str(item.get('rating', '4.5')).replace('.', '', 1).isdigit() else 4.5,
        })
    print(json.dumps({"suggestions": normalized}))


async def run():
    try:
        raw = sys.stdin.read()
        data = json.loads(raw)
        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            print(json.dumps({"error": "EMERGENT_LLM_KEY not set"}))
            return
        mode = data.get('mode', 'chat')
        if mode == 'suggest':
            await run_suggest(api_key, data)
        else:
            await run_chat(api_key, data)
    except Exception as e:
        print(json.dumps({"error": f"{type(e).__name__}: {str(e)}"}))


if __name__ == '__main__':
    asyncio.run(run())
