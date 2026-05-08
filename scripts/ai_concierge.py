#!/usr/bin/env python3
"""AI helper bridge.
Modes (sent in JSON over stdin):
  - chat (default): {session_id, system_message, history[], user_message, model}
  - suggest: {mode:"suggest", category, location, existing[], count, model}
Outputs JSON: {response: "..."} for chat, {suggestions: [...]} for suggest.
Logs to stderr for debugging.
"""
import sys, os, json, asyncio, re
from dotenv import load_dotenv

load_dotenv('/app/.env')

from emergentintegrations.llm.chat import LlmChat, UserMessage


def log(*args):
    print('[ai_concierge]', *args, file=sys.stderr, flush=True)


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
    if not text:
        return None
    # Strip markdown code blocks
    m = re.search(r'```(?:json)?\s*(\[[\s\S]*?\])\s*```', text)
    if m:
        try:
            return json.loads(m.group(1))
        except Exception as e:
            log('markdown json parse failed:', e)
    # Greedy match: first [ to last ]
    s = text.find('[')
    e = text.rfind(']')
    if s != -1 and e != -1 and e > s:
        try:
            return json.loads(text[s:e+1])
        except Exception as ex:
            log('greedy json parse failed:', ex)
    # Try whole text
    try:
        return json.loads(text)
    except Exception:
        return None


async def run_suggest(api_key, data):
    category = data.get('category', 'restaurants')
    location = data.get('location', '').strip()
    existing = data.get('existing', [])
    count = int(data.get('count', 6))
    model = data.get('model', 'gpt-4o-mini')
    fallback_model = 'gpt-5-nano'  # If gpt-4o-mini fails, try gpt-5-nano
    session_id = f"suggest-{category}"

    log(f'Suggesting {count} {category} near "{location}" using {model}; existing={len(existing)}')

    if not location:
        print(json.dumps({"suggestions": [], "error": "No location provided"}))
        return

    existing_text = ', '.join(existing[:20]) if existing else 'none'

    category_hints = {
        'restaurants': 'authentic local restaurants, taverns (konobas), bistros — prefer family-run and locally beloved over tourist traps',
        'beaches': 'best swimming beaches, lakes, river spots — sandy, pebbled, or hidden coves. For inland locations, include nearby lakes (e.g. Sabljaci) and famous beach towns within 1-2 hours drive',
        'bars': 'characterful bars, wine bars, craft beer pubs, cocktail spots, cafés that serve drinks in the evening',
        'attractions': 'top sights, castles, museums, viewpoints, natural landmarks (caves, canyons, lakes), historic sites',
        'activities': 'outdoor activities, hikes, water sports, bike routes, guided tours, family-friendly experiences',
        'shops': 'distinctive boutiques, local markets, artisan workshops, food shops with regional specialties',
        'nightlife': 'late-night bars, clubs, live music venues, evening hangouts',
        'hiddenGems': 'lesser-known places loved by locals — secret viewpoints, off-beat eateries, quiet spots, niche experiences',
    }
    hint = category_hints.get(category, category)

    system = (
        f"You are a deeply knowledgeable local travel expert. "
        f"For the given location, recommend {hint}. "
        f"IMPORTANT: If the location is a small town/village with few options, expand naturally to nearby villages and the surrounding region (within ~30 km, or further for beaches). Always return at least 4 useful options. "
        f"Use real, currently-existing places that you know about. If unsure of exact details, infer the most likely real spot and keep address conservative. "
        f"Output ONLY a valid JSON array (no markdown, no commentary, no preamble). "
        f"Each object has keys: "
        f'"name" (string), '
        f'"description" (1-2 sentence string explaining why a guest should go), '
        f'"address" (string with street + city + country, real if possible, else city + country), '
        f'"rating" (number 4.0-5.0, your best estimate), '
        f'"websiteUrl" (string — real homepage URL if you know it, else empty string ""), '
        f'"imageUrl" (string — leave empty string "" for now).'
    )

    user = (
        f"Location: {location}\n"
        f"Category: {category}\n"
        f"Number of suggestions: {count} (return at least 4 even if you must include nearby villages within ~30 km)\n"
        f"Avoid duplicates of: {existing_text}\n\n"
        f"Return ONLY the JSON array, nothing else."
    )

    log('System prompt length:', len(system))

    # Try with retries + fallback model
    text = None
    last_err = None
    attempts = [
        (model, 1),       # primary
        (model, 3),       # primary, after 2s
        (fallback_model, 1),  # fallback
    ]
    for try_model, delay in attempts:
        if delay > 1:
            await asyncio.sleep(delay)
        try:
            log(f'Calling {try_model} (delay {delay}s before)…')
            chat = LlmChat(api_key=api_key, session_id=session_id + '-' + try_model, system_message=system).with_model('openai', try_model)
            resp = await chat.send_message(UserMessage(text=user))
            text = str(resp)
            log('Got response from', try_model, '— length', len(text))
            break
        except Exception as e:
            last_err = e
            log(f'{try_model} failed:', repr(e)[:200])
            continue

    if text is None:
        print(json.dumps({"suggestions": [], "error": f"AI service unavailable after retries: {repr(last_err)[:120]}"}))
        return

    log('Raw AI response (first 400 chars):', text[:400])

    parsed = extract_json_array(text) or []
    log(f'Parsed {len(parsed)} suggestions from AI')

    normalized = []
    for item in parsed[:count]:
        if not isinstance(item, dict):
            continue
        try:
            rating_raw = item.get('rating', 4.5)
            rating = float(rating_raw) if rating_raw not in (None, '') else 4.5
        except Exception:
            rating = 4.5
        normalized.append({
            'name': str(item.get('name', '')).strip(),
            'description': str(item.get('description', '')).strip(),
            'address': str(item.get('address', '')).strip(),
            'rating': rating,
            'websiteUrl': str(item.get('websiteUrl') or item.get('website') or item.get('url') or '').strip(),
            'imageUrl': str(item.get('imageUrl') or item.get('image') or '').strip(),
        })
    normalized = [n for n in normalized if n['name']]
    log(f'Returning {len(normalized)} normalized suggestions')

    out = {"suggestions": normalized}
    if not normalized:
        out['error'] = 'AI returned no usable suggestions. Raw text starts: ' + text[:120]
    print(json.dumps(out, ensure_ascii=False))


async def run_translate(api_key, data):
    """Translate a JSON object of host content into the target language.
    Input:  { mode:"translate", target_lang:"hr", source_text:{...} }
    Output: { translation: {...same shape, translated values} }
    """
    target = (data.get('target_lang') or 'en').lower()
    source = data.get('source_text') or {}
    model = data.get('model', 'gpt-4o-mini')
    fallback_model = 'gpt-5-nano'
    session_id = f"translate-{target}"

    lang_names = {
        'en': 'English', 'hr': 'Croatian (Hrvatski)', 'de': 'German (Deutsch)',
        'it': 'Italian (Italiano)', 'fr': 'French (Français)', 'es': 'Spanish (Español)'
    }
    target_name = lang_names.get(target, target)

    log(f'Translating to {target_name} via {model}; payload keys={list(source.keys())}')

    if not source:
        print(json.dumps({"translation": {}}))
        return

    # Compact JSON input — preserves shape so we can merge back.
    src_json = json.dumps(source, ensure_ascii=False)

    system = (
        f"You are a professional translator for vacation rental host content. "
        f"Translate ALL string values in the provided JSON object into {target_name}. "
        f"CRITICAL RULES:\n"
        f"1. Preserve the EXACT JSON structure, all keys, all arrays, all numbers, all booleans.\n"
        f"2. Translate ONLY the string VALUES — never translate keys.\n"
        f"3. Keep these untouched even if they look like text: phone numbers, URLs (http:/https:), emails, "
        f"   street addresses, city/country names that are proper nouns, restaurant/business names, "
        f"   WiFi SSIDs and passwords, lock-box codes, brand names.\n"
        f"4. If a value is empty or null, keep it as-is.\n"
        f"5. Output ONLY the translated JSON — no markdown fences, no commentary, no preamble."
    )

    user = f"Translate the values of this JSON to {target_name}:\n\n{src_json}\n\nReturn the translated JSON only."

    text = None
    last_err = None
    for try_model, delay in [(model, 1), (model, 3), (fallback_model, 1)]:
        if delay > 1:
            await asyncio.sleep(delay)
        try:
            log(f'Calling {try_model}…')
            chat = LlmChat(api_key=api_key, session_id=session_id + '-' + try_model, system_message=system).with_model('openai', try_model)
            resp = await chat.send_message(UserMessage(text=user))
            text = str(resp)
            log(f'Got response from {try_model} — length {len(text)}')
            break
        except Exception as e:
            last_err = e
            log(f'{try_model} failed:', repr(e)[:200])

    if text is None:
        print(json.dumps({"translation": {}, "error": f"AI service unavailable: {repr(last_err)[:120]}"}))
        return

    # Try to extract JSON object
    parsed = None
    # Strip markdown
    m = re.search(r'```(?:json)?\s*(\{[\s\S]*?\})\s*```', text)
    if m:
        try:
            parsed = json.loads(m.group(1))
        except Exception as e:
            log('markdown parse failed:', e)
    if parsed is None:
        s = text.find('{')
        e_idx = text.rfind('}')
        if s != -1 and e_idx != -1 and e_idx > s:
            try:
                parsed = json.loads(text[s:e_idx + 1])
            except Exception as ex:
                log('greedy obj parse failed:', ex)
    if parsed is None:
        try:
            parsed = json.loads(text)
        except Exception:
            parsed = {}

    if not isinstance(parsed, dict):
        parsed = {}

    print(json.dumps({"translation": parsed}, ensure_ascii=False))


async def run():
    try:
        raw = sys.stdin.read()
        data = json.loads(raw)
        api_key = os.environ.get('EMERGENT_LLM_KEY') or os.environ.get('OPENAI_API_KEY')
        if not api_key:
            print(json.dumps({"error": "EMERGENT_LLM_KEY (or OPENAI_API_KEY) not set"}))
            return
        mode = data.get('mode', 'chat')
        if mode == 'suggest':
            await run_suggest(api_key, data)
        elif mode == 'translate':
            await run_translate(api_key, data)
        else:
            await run_chat(api_key, data)
    except Exception as e:
        log('Top-level error:', repr(e))
        print(json.dumps({"error": f"{type(e).__name__}: {str(e)}"}))


if __name__ == '__main__':
    asyncio.run(run())
