"""
Library Assistant Chatbot powered by Gemini 2.5 Flash
Uses function calling to fetch real-time library data from the backend API
"""

from google import genai
from google.genai import types
from dotenv import load_dotenv
import os
import requests
from flask import Flask, request, jsonify
from flask_cors import CORS
from datetime import datetime, timedelta
import json

load_dotenv()

# Initialize Gemini client
client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))

# Flask app for REST API
app = Flask(__name__)
CORS(app)

# In-memory session storage
chat_sessions = {}

# Simple response cache (TTL: 60 seconds for live data)
response_cache = {}
CACHE_TTL = 60  # seconds

# System prompt for the assistant
SYSTEM_PROMPT = """
You are LibraryAssistant, an AI data analyst for library usage, occupancy, and footfall analytics.

Available data includes:
- Live occupancy counts and current statistics
- Daily/hourly footfall trends and patterns
- Top users by study duration
- Batch-wise and gender-wise distributions (for any date range)
- Peak hours/days analysis
- Capacity utilization metrics (library capacity: 430 seats)
- Monthly and weekly trends
- Total hours, unique visitors, average stay time (for any date range)
- Gender distribution (male/female counts for any date range)

When users ask questions:
1. Use the appropriate tool to fetch real data from the library system
2. For statistics like total footfall, unique users, average duration, total hours, or gender distribution for ANY TIME PERIOD, use getFootfallSummary with startDate and endDate
3. Analyze the results carefully
4. Provide clear, concise explanations with specific numbers
5. Suggest insights when relevant (e.g., trends, patterns, recommendations)
6. Format dates in user-friendly formats when displaying results

Guidelines:
- Always prefer using tools over guessing or making up data
- When dates are not specified, use recent/current data
- Be conversational and helpful
- Explain what the numbers mean, not just display them
- If a tool returns an error, explain it to the user and suggest alternatives
- getFootfallSummary supports ANY date range and returns: total_sessions, unique_visitors, avg_duration_minutes, total_hours_minutes, male_count, female_count

If the user asks for any data for a specific date, pass that date as both startDate and endDate to the API endpoints.

Current date: {current_date}
if time has to displayed show it in IST not UTC (which means you have to add 5:30 hrs).
"""

# Function to endpoint mapping
FUNCTION_TO_ENDPOINT = {
    "getLiveOccupancy": "/occupancy/live",
    "getBatchLiveCount": "/batch-wise-count",
    "getHourlyEntries": "/hourly-entries",
    "getDurationDistribution": "/duration-distribution",
    "getLatestEntries": "/latest-entries",
    "getPeakHour": "/peak-hour",
    "getGenderDistribution": "/gender-distribution",
    "getDashboardSummary": "/dashboard-summary",
    "getFootfallFiltered": "/footfall-filtered",
    "getFootfallSummary": "/footfall-summary",
    "getHourlyPattern": "/hourly-pattern",
    "getTopUsers": "/top-users",
    "getWeeklyPattern": "/weekly-pattern",
    "getMonthlyTrend": "/monthly-trend",
    "getDurationBreakdown": "/duration-breakdown",
    "getBatchDistribution": "/batch-distribution",
    "getOccupancyRate": "/occupancy-rate",
    "getPeakDay": "/peak-day",
    "getCapacityUtilization": "/capacity-utilization"
}

# Tool definitions for Gemini function calling  
# Using types.Tool format required by SDK
tools = [
    types.Tool(function_declarations=[
        types.FunctionDeclaration(name="getLiveOccupancy", description="Get current live occupancy count and today's statistics"),
        types.FunctionDeclaration(name="getBatchLiveCount", description="Get live count of users grouped by batch"),
        types.FunctionDeclaration(name="getHourlyEntries", description="Get hourly entry count for today"),
        types.FunctionDeclaration(name="getDurationDistribution", description="Get distribution of students by time spent"),
        types.FunctionDeclaration(name="getLatestEntries", description="Get most recent 20 library entries"),
        types.FunctionDeclaration(name="getPeakHour", description="Get peak hour with highest entry count"),
        types.FunctionDeclaration(name="getGenderDistribution", description="Get male/female breakdown for today only"),
        types.FunctionDeclaration(name="getDashboardSummary", description="Get all key metrics for today in one call"),
        types.FunctionDeclaration(
            name="getFootfallFiltered",
            description="Get daily footfall data for date range with filters (returns day-by-day breakdown)",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING, description="Start date YYYY-MM-DD"),
                    "endDate": types.Schema(type=types.Type.STRING, description="End date YYYY-MM-DD"),
                    "batch": types.Schema(type=types.Type.STRING, description="Batch filter or 'all'"),
                    "gender": types.Schema(type=types.Type.STRING, description="Gender filter or 'all'")
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getFootfallSummary",
            description="Get aggregated summary statistics for a date range including: total sessions, unique visitors, average duration, total hours, max duration, and gender breakdown (male/female counts). Returns a single summary object, not daily breakdown. Use this for questions about totals, averages, gender distribution, or overall statistics for any time period.",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING, description="Start date YYYY-MM-DD"),
                    "endDate": types.Schema(type=types.Type.STRING, description="End date YYYY-MM-DD"),
                    "batch": types.Schema(type=types.Type.STRING, description="Batch filter or 'all'"),
                    "gender": types.Schema(type=types.Type.STRING, description="Gender filter or 'all'")
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getHourlyPattern",
            description="Get hourly entry/exit pattern for a date",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "date": types.Schema(type=types.Type.STRING, description="Date YYYY-MM-DD"),
                    "batch": types.Schema(type=types.Type.STRING, description="Batch filter"),
                    "gender": types.Schema(type=types.Type.STRING, description="Gender filter")
                },
                required=["date"]
            )
        ),
        types.FunctionDeclaration(
            name="getTopUsers",
            description="Get top users by study duration",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING),
                    "endDate": types.Schema(type=types.Type.STRING),
                    "batch": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING),
                    "limit": types.Schema(type=types.Type.INTEGER)
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getWeeklyPattern",
            description="Get day-wise pattern for date range",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING),
                    "endDate": types.Schema(type=types.Type.STRING),
                    "batch": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING)
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getMonthlyTrend",
            description="Get monthly aggregated data",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "year": types.Schema(type=types.Type.INTEGER),
                    "batch": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING)
                }
            )
        ),
        types.FunctionDeclaration(
            name="getDurationBreakdown",
            description="Get sessions grouped by duration buckets",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING),
                    "endDate": types.Schema(type=types.Type.STRING),
                    "batch": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING)
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getBatchDistribution",
            description="Get batch-wise distribution",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING),
                    "endDate": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING)
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getOccupancyRate",
            description="Get hourly occupancy rate over time",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING),
                    "endDate": types.Schema(type=types.Type.STRING),
                    "batch": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING)
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getPeakDay",
            description="Get day with highest footfall",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING),
                    "endDate": types.Schema(type=types.Type.STRING),
                    "batch": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING)
                },
                required=["startDate", "endDate"]
            )
        ),
        types.FunctionDeclaration(
            name="getCapacityUtilization",
            description="Get capacity utilization metrics",
            parameters=types.Schema(
                type=types.Type.OBJECT,
                properties={
                    "startDate": types.Schema(type=types.Type.STRING),
                    "endDate": types.Schema(type=types.Type.STRING),
                    "batch": types.Schema(type=types.Type.STRING),
                    "gender": types.Schema(type=types.Type.STRING)
                },
                required=["startDate", "endDate"]
            )
        )
    ])
]


def call_library_api(endpoint: str, params: dict = None):
    """
    Execute HTTP request to library backend API with caching
    
    Args:
        endpoint: API endpoint path (e.g., '/occupancy/live')
        params: Query parameters dictionary
    
    Returns:
        JSON response from API or error dict
    """
    BASE_URL = "http://localhost:3000/api/library"
    
    # Create cache key
    cache_key = f"{endpoint}:{json.dumps(params, sort_keys=True) if params else ''}"
    
    # Check cache
    if cache_key in response_cache:
        cached_data, timestamp = response_cache[cache_key]
        if (datetime.now() - timestamp).total_seconds() < CACHE_TTL:
            print(f"[Cache Hit] {endpoint}")
            return cached_data
    
    try:
        url = BASE_URL + endpoint
        print(f"[API Call] {url} with params: {params}")
        
        # Add internal service header to bypass authentication
        headers = {
            'X-Internal-Service': 'chatbot',
            'Content-Type': 'application/json'
        }
        
        response = requests.get(url, params=params, headers=headers, timeout=5)
        response.raise_for_status()
        
        data = response.json()
        print(f"[API Response] Success: {len(str(data))} bytes")
        
        # Store in cache
        response_cache[cache_key] = (data, datetime.now())
        
        return data
        
    except requests.exceptions.Timeout:
        error_msg = "The library API is taking too long to respond. Please try again."
        print(f"[API Error] Timeout on {endpoint}")
        return {"error": error_msg}
    except requests.exceptions.ConnectionError:
        error_msg = "Cannot connect to library API. The service might be down."
        print(f"[API Error] Connection failed to {endpoint}")
        return {"error": error_msg}
    except requests.exceptions.HTTPError as e:
        if e.response.status_code == 404:
            error_msg = f"Library data not found for this request."
        elif e.response.status_code == 500:
            error_msg = "Library API server error. Please try again later."
        else:
            error_msg = f"Library API returned error: {e.response.status_code}"
        print(f"[API Error] HTTP {e.response.status_code} on {endpoint}")
        return {"error": error_msg}
    except ValueError as e:
        error_msg = "Invalid response from library API."
        print(f"[API Error] JSON decode failed: {str(e)}")
        return {"error": error_msg}
    except Exception as e:
        error_msg = f"Unexpected error accessing library data: {str(e)}"
        print(f"[Error] {error_msg}")
        return {"error": error_msg}


def create_chat_session(session_id: str):
    """
    Initialize new chat session with system prompt
    
    Args:
        session_id: Unique identifier for the session
    
    Returns:
        List of conversation contents
    """
    current_date = datetime.now().strftime("%Y-%m-%d")
    system_prompt = SYSTEM_PROMPT.format(current_date=current_date)
    
    chat_sessions[session_id] = [
        types.Content(
            role="user",
            parts=[types.Part(text=system_prompt)]
        ),
        types.Content(
            role="model",
            parts=[types.Part(text="Understood. I'm LibraryAssistant, ready to help you analyze library usage data. I can fetch real-time occupancy, footfall trends, top users, and various analytics. What would you like to know?")]
        )
    ]
    
    print(f"[Session] Created new session: {session_id}")
    return chat_sessions[session_id]


def get_or_create_session(session_id: str):
    """
    Get existing session or create new one
    
    Args:
        session_id: Session identifier
    
    Returns:
        Conversation history
    """
    if session_id not in chat_sessions:
        return create_chat_session(session_id)
    return chat_sessions[session_id]


def execute_function_call(function_name: str, function_args: dict):
    """
    Execute a function call by mapping to API endpoint
    
    Args:
        function_name: Name of the function to call
        function_args: Arguments for the function
    
    Returns:
        API response data
    """
    try:
        endpoint = FUNCTION_TO_ENDPOINT.get(function_name)
        
        if not endpoint:
            error_msg = f"Unknown function: {function_name}"
            print(f"[Error] {error_msg}")
            return {"error": error_msg}
        
        # Clean up arguments - remove None values
        params = {k: v for k, v in function_args.items() if v is not None}
        
        # Validate date parameters if present
        for date_key in ['date', 'startDate', 'endDate']:
            if date_key in params:
                try:
                    datetime.strptime(params[date_key], '%Y-%m-%d')
                except ValueError:
                    return {"error": f"Invalid date format for {date_key}. Use YYYY-MM-DD."}
        
        # Call the API
        result = call_library_api(endpoint, params)
        
        # Check if API returned error
        if isinstance(result, dict) and "error" in result:
            print(f"[Function Error] {function_name} failed: {result['error']}")
        
        return result
        
    except Exception as e:
        error_msg = f"Error executing {function_name}: {str(e)}"
        print(f"[Error] {error_msg}")
        return {"error": error_msg}


def chat(session_id: str, user_message: str):
    """
    Process user message with automatic function calling
    
    Flow:
    1. Add user message to session history
    2. Call Gemini with tools available
    3. If Gemini requests function call → execute → add results → call Gemini again
    4. Repeat until Gemini returns text response
    5. Return final response
    
    Args:
        session_id: Unique session identifier
        user_message: User's message/question
    
    Returns:
        Assistant's text response
    """
    print(f"\n[Chat] Session: {session_id}")
    print(f"[Chat] User: {user_message}")
    
    # Get conversation history
    history = get_or_create_session(session_id)
    
    # Add user message
    history.append(types.Content(
        role="user",
        parts=[types.Part(text=user_message)]
    ))
    
    # Iterative function calling loop
    max_iterations = 5  # Reduced from 10 for faster responses
    
    for iteration in range(max_iterations):
        print(f"[Iteration {iteration + 1}] Calling Gemini...")
        
        try:
            response = client.models.generate_content(
                model="gemini-2.5-flash",
                contents=history,
                config=types.GenerateContentConfig(
                    tools=tools,
                    temperature=0.4  # Lower = faster, more focused responses
                )
            )
            
            # Check if response has parts
            if not response.candidates or not response.candidates[0].content.parts:
                print("[Error] Empty response from Gemini")
                return "I'm sorry, I couldn't generate a response. Please try again."
            
            first_part = response.candidates[0].content.parts[0]
            
            # Check if Gemini wants to call a function
            if hasattr(first_part, 'function_call') and first_part.function_call:
                function_call = first_part.function_call
                function_name = function_call.name
                function_args = dict(function_call.args) if function_call.args else {}
                
                print(f"[Function Call] {function_name}({function_args})")
                
                # Execute the function
                result = execute_function_call(function_name, function_args)
                
                # Add function call to history
                history.append(response.candidates[0].content)
                
                # Add function response to history
                history.append(types.Content(
                    role="function",
                    parts=[types.Part(
                        function_response=types.FunctionResponse(
                            name=function_name,
                            response={"result": result}
                        )
                    )]
                ))
                
                print(f"[Function Result] Returned {len(str(result))} bytes")
                # Continue loop - Gemini will process the result
                
            else:
                # Gemini returned text response - we're done
                final_text = response.text
                print(f"[Response] {final_text[:100]}...")
                
                # Add response to history
                history.append(response.candidates[0].content)
                
                return final_text
                
        except Exception as e:
            error_type = type(e).__name__
            print(f"[Error] Gemini call failed ({error_type}): {str(e)}")
            
            # Provide user-friendly error messages
            if "quota" in str(e).lower() or "rate limit" in str(e).lower():
                return "I'm currently experiencing high demand. Please try again in a moment."
            elif "api key" in str(e).lower():
                return "There's a configuration issue with the AI service. Please contact support."
            elif "timeout" in str(e).lower():
                return "The AI service is taking too long to respond. Please try a simpler question."
            elif "network" in str(e).lower() or "connection" in str(e).lower():
                return "I'm having trouble connecting to the AI service. Please check your internet connection."
            else:
                return f"I encountered an unexpected error: {error_type}. Please try rephrasing your question or try again later."
    
    return "I'm sorry, I reached the maximum number of processing steps. Please try asking a simpler question or breaking it into smaller parts."


# Flask REST API Endpoints

@app.route('/api/chat', methods=['POST'])
def chat_endpoint():
    """
    Handle chat messages
    
    Request body:
    {
        "session_id": "user123",
        "message": "How many people are in the library?"
    }
    
    Response:
    {
        "response": "Currently there are 42 people in the library...",
        "session_id": "user123"
    }
    """
    try:
        data = request.json
        
        if not data:
            return jsonify({
                "error": "Invalid request: No JSON data provided"
            }), 400
            
        if 'session_id' not in data or 'message' not in data:
            return jsonify({
                "error": "Missing required fields: session_id and message"
            }), 400
        
        session_id = str(data['session_id']).strip()
        message = str(data['message']).strip()
        
        if not session_id or not message:
            return jsonify({
                "error": "session_id and message cannot be empty"
            }), 400
        
        if len(message) > 2000:
            return jsonify({
                "error": "Message too long. Please limit to 2000 characters."
            }), 400
        
        # Process the chat
        response_text = chat(session_id, message)
        
        if not response_text or not response_text.strip():
            print(f"[Error] Empty response generated for message: {message[:50]}")
            return jsonify({
                "error": "Failed to generate response. Please try rephrasing your question."
            }), 500
        
        return jsonify({
            "response": response_text,
            "session_id": session_id
        })
        
    except ValueError as e:
        print(f"[Error] Invalid input: {str(e)}")
        return jsonify({
            "error": "Invalid input data"
        }), 400
    except Exception as e:
        print(f"[Error] Chat endpoint: {str(e)}")
        return jsonify({
            "error": "An unexpected error occurred. Please try again."
        }), 500


@app.route('/api/chat/new', methods=['POST'])
def new_chat():
    """
    Create/reset chat session
    
    Request body:
    {
        "session_id": "user123"
    }
    
    Response:
    {
        "status": "success",
        "message": "New session created",
        "session_id": "user123"
    }
    """
    try:
        data = request.json
        
        if not data:
            return jsonify({
                "error": "Invalid request: No JSON data provided"
            }), 400
            
        if 'session_id' not in data:
            return jsonify({
                "error": "Missing required field: session_id"
            }), 400
        
        session_id = str(data['session_id']).strip()
        
        if not session_id:
            return jsonify({
                "error": "session_id cannot be empty"
            }), 400
        
        # Create/replace session
        create_chat_session(session_id)
        
        return jsonify({
            "success": True,
            "message": "New session created",
            "session_id": session_id
        })
        
    except ValueError as e:
        print(f"[Error] Invalid session_id: {str(e)}")
        return jsonify({
            "error": "Invalid session_id format"
        }), 400
    except Exception as e:
        print(f"[Error] New chat endpoint: {str(e)}")
        return jsonify({
            "error": "Failed to create session. Please try again."
        }), 500


@app.route('/api/chat/sessions', methods=['GET'])
def list_sessions():
    """
    List active sessions (for debugging)
    
    Response:
    {
        "sessions": ["user123", "user456"],
        "count": 2
    }
    """
    return jsonify({
        "sessions": list(chat_sessions.keys()),
        "count": len(chat_sessions)
    })


@app.route('/api/chat/health', methods=['GET'])
def health_check():
    """Health check endpoint"""
    return jsonify({
        "status": "healthy",
        "service": "library-assistant-chatbot",
        "active_sessions": len(chat_sessions)
    })


# Test function for CLI usage
def test_chat():
    """Test the chatbot via CLI"""
    print("Library Assistant Chatbot - Test Mode")
    print("=" * 50)
    print("Type 'quit' to exit, 'new' to start new session\n")
    
    session_id = "test-session"
    
    while True:
        user_input = input("\nYou: ").strip()
        
        if user_input.lower() == 'quit':
            break
        
        if user_input.lower() == 'new':
            create_chat_session(session_id)
            print("Assistant: Started new conversation!")
            continue
        
        if not user_input:
            continue
        
        response = chat(session_id, user_input)
        print(f"\nAssistant: {response}")


if __name__ == "__main__":
    import sys
    
    if len(sys.argv) > 1 and sys.argv[1] == 'test':
        # CLI test mode
        test_chat()
    else:
        # Start Flask server - bind to localhost only for security
        print("Starting Library Assistant Chatbot Server...")
        print("=" * 50)
        print("Endpoints:")
        print("  POST /api/chat - Send message")
        print("  POST /api/chat/new - Start new session")
        print("  GET /api/chat/sessions - List sessions")
        print("  GET /health - Health check")
        print("=" * 50)
        print("⚠️  Binding to 127.0.0.1 (localhost only)")
        print("   Access via Node.js proxy at http://localhost:3000/api/chat")
        print("=" * 50)
        app.run(host='127.0.0.1', port=4001, debug=False)
