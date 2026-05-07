#!/usr/bin/env python3
"""AI concierge bridge: reads JSON from stdin, calls emergentintegrations LlmChat, prints JSON response.
Input JSON: {"session_id": str, "system_message": str, "history": [{role, content}], "user_message": str, "model": str}
Output JSON: {"response": str} or {"error": str}
"""
import sys, os, json, asyncio
from dotenv import load_dotenv

# Load .env from /app
load_dotenv('/app/.env')

from emergentintegrations.llm.chat import LlmChat, UserMessage


async def run():
    try:
        raw = sys.stdin.read()
        data = json.loads(raw)
        session_id = data.get('session_id', 'default')
        system_message = data.get('system_message', 'You are a helpful concierge.')
        history = data.get('history', [])
        user_message = data.get('user_message', '')
        model = data.get('model', 'gpt-5')

        api_key = os.environ.get('EMERGENT_LLM_KEY')
        if not api_key:
            print(json.dumps({"error": "EMERGENT_LLM_KEY not set"}))
            return

        # Compose system message with conversation history baked in (since lib doesn't support history injection cleanly)
        full_system = system_message
        if history:
            convo = '\n\nRecent conversation so far:\n' + '\n'.join(
                [f"{m['role'].capitalize()}: {m['content']}" for m in history[-10:]]
            )
            full_system = system_message + convo

        chat = LlmChat(
            api_key=api_key,
            session_id=session_id,
            system_message=full_system,
        ).with_model('openai', model)

        msg = UserMessage(text=user_message)
        resp = await chat.send_message(msg)
        print(json.dumps({"response": str(resp)}))
    except Exception as e:
        print(json.dumps({"error": f"{type(e).__name__}: {str(e)}"}))


if __name__ == '__main__':
    asyncio.run(run())
