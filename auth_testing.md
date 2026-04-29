# Auth Testing Playbook (saved from integration_playbook_expert_v2)

Source: Emergent-managed Google Auth — see playbook delivered by integration agent.
Use this when calling testing agent to test auth-gated flows in OpisAI.

## Step 1: Create Test User & Session
```
mongosh --eval "
use('test_database');
var userId = 'test-user-' + Date.now();
var sessionToken = 'test_session_' + Date.now();
db.users.insertOne({
  user_id: userId,
  email: 'test.user.' + Date.now() + '@example.com',
  name: 'Test User',
  picture: 'https://via.placeholder.com/150',
  created_at: new Date()
});
db.user_sessions.insertOne({
  user_id: userId,
  session_token: sessionToken,
  expires_at: new Date(Date.now() + 7*24*60*60*1000),
  created_at: new Date()
});
print('Session token: ' + sessionToken);
print('User ID: ' + userId);
"
```

## Step 2: Test Backend API
```
curl -X GET "$BASE/api/auth/me" -H "Authorization: Bearer YOUR_SESSION_TOKEN"
curl -X GET "$BASE/api/usage/me" -H "Authorization: Bearer YOUR_SESSION_TOKEN"
```

## Step 3: Browser Testing
Set cookie `session_token` (httpOnly, secure, sameSite=None) and navigate.

## Checklist
- user_id is custom UUID, MongoDB `_id` excluded with `{"_id": 0}` projection
- Session user_id matches user's user_id exactly
- /api/auth/me returns user data with user_id

## OpisAI specifics
- After login, frontend should call `POST /api/auth/link-device` with `{device_id}` to migrate guest usage/history to the user account.
- Authenticated endpoints accept `Authorization: Bearer <session_token>` OR cookie `session_token`.
