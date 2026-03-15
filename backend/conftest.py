import sys
import os

# Ensure the backend directory is in the python path for tests
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
# Wait, the user specifically asked for:
# import sys
# import os
# sys.path.insert(0, os.path.dirname(__file__))
# But if it's in backend/conftest.py, os.path.dirname(__file__) is 'backend'.
# If we run from within backend, that's already the root.
# Actually, the user's specific request is:
import sys
import os
sys.path.insert(0, os.path.dirname(__file__))
