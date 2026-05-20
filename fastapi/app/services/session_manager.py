"""
Query Session Manager (SDD Feature #16)
Multi-turn conversational state for Ask Anything sessions.
Follow-up question generation per PRD §6.2.6.
"""
import time
import uuid
from typing import Optional

# In-memory session store (replaces Redis per our architecture)
_sessions: dict = {}

SESSION_TTL_SECONDS = 1800  # 30 minutes per SDD §16
MAX_HISTORY_MESSAGES = 20


def create_session(
    user_id: str = None,
    org_id: str = None,
    context_type: str = None,
    context_id: str = None,
) -> dict:
    """Create a new Ask Anything session."""
    session_id = uuid.uuid4().hex
    session = {
        "session_id": session_id,
        "user_id": user_id,
        "org_id": org_id,
        "context_type": context_type,
        "context_id": context_id,
        "messages": [],
        "retrieval_cache": None,
        "created_at": time.time(),
        "last_active_at": time.time(),
    }
    _sessions[session_id] = session
    return session


def get_session(session_id: str) -> Optional[dict]:
    """
    Retrieve a session by ID.
    Returns None if session expired or not found.
    Per SDD: session not found → create new session (no error to user).
    """
    session = _sessions.get(session_id)
    if not session:
        return None
    
    # Check TTL
    if time.time() - session["last_active_at"] > SESSION_TTL_SECONDS:
        # Expired — clean up
        del _sessions[session_id]
        return None
    
    return session


def get_or_create_session(
    session_id: str = None,
    user_id: str = None,
    org_id: str = None,
    context_type: str = None,
    context_id: str = None,
) -> dict:
    """Get existing session or create new one per SDD §16."""
    if session_id:
        session = get_session(session_id)
        if session:
            return session
    
    return create_session(user_id, org_id, context_type, context_id)


def add_message(session_id: str, role: str, content: str, sources: list = None) -> bool:
    """Add a message to the session history."""
    session = get_session(session_id)
    if not session:
        return False
    
    message = {
        "role": role,
        "content": content,
        "sources": sources or [],
        "timestamp": time.time(),
    }
    
    session["messages"].append(message)
    session["last_active_at"] = time.time()
    
    # Trim to max history
    if len(session["messages"]) > MAX_HISTORY_MESSAGES:
        session["messages"] = session["messages"][-MAX_HISTORY_MESSAGES:]
    
    return True


def get_conversation_history(session_id: str) -> list:
    """Get the conversation history for prompt building."""
    session = get_session(session_id)
    if not session:
        return []
    
    return [
        {"role": msg["role"], "content": msg["content"]}
        for msg in session["messages"]
    ]


def set_retrieval_cache(session_id: str, cache_data: list) -> bool:
    """Cache retrieval context for session duration (avoids re-fetching on follow-ups)."""
    session = get_session(session_id)
    if not session:
        return False
    
    session["retrieval_cache"] = cache_data
    session["last_active_at"] = time.time()
    return True


def get_retrieval_cache(session_id: str) -> Optional[list]:
    """Get cached retrieval context for this session."""
    session = get_session(session_id)
    if not session:
        return None
    return session.get("retrieval_cache")


def end_session(session_id: str) -> bool:
    """Explicitly end a session."""
    if session_id in _sessions:
        del _sessions[session_id]
        return True
    return False


def get_session_info(session_id: str) -> Optional[dict]:
    """Get session metadata without full message history."""
    session = get_session(session_id)
    if not session:
        return None
    
    return {
        "session_id": session["session_id"],
        "context_type": session["context_type"],
        "context_id": session["context_id"],
        "message_count": len(session["messages"]),
        "created_at": session["created_at"],
        "last_active_at": session["last_active_at"],
        "has_retrieval_cache": session.get("retrieval_cache") is not None,
    }


def cleanup_expired_sessions():
    """Remove all expired sessions. Called periodically."""
    now = time.time()
    expired = [
        sid for sid, session in _sessions.items()
        if now - session["last_active_at"] > SESSION_TTL_SECONDS
    ]
    for sid in expired:
        del _sessions[sid]
    return len(expired)


def list_active_sessions(user_id: str = None) -> list:
    """List active sessions, optionally filtered by user."""
    cleanup_expired_sessions()
    sessions = []
    for session in _sessions.values():
        if user_id and session.get("user_id") != user_id:
            continue
        sessions.append(get_session_info(session["session_id"]))
    return [s for s in sessions if s is not None]
