from fastapi import FastAPI, HTTPException
from pydantic import BaseModel
import ollama
import faiss
import pickle
import numpy as np
import os
from fastapi.middleware.cors import CORSMiddleware
from typing import List, Optional

app = FastAPI()

# Enable CORS for the React frontend
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["*"],
    allow_headers=["*"],
)

# Paths
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
INDEX_PATH = os.path.join(BASE_DIR, "movie_index.faiss")
METADATA_PATH = os.path.join(BASE_DIR, "movie_metadata.pkl")

# Global state
index = None
metadata = None

def load_data():
    global index, metadata
    if os.path.exists(INDEX_PATH) and os.path.exists(METADATA_PATH):
        print("Loading FAISS index and metadata...")
        index = faiss.read_index(INDEX_PATH)
        with open(METADATA_PATH, 'rb') as f:
            metadata = pickle.load(f)
        return True
    return False

class ChatRequest(BaseModel):
    message: str

@app.get("/health")
def health():
    data_loaded = load_data() if index is None else True
    return {"status": "ok", "data_loaded": data_loaded}

@app.post("/chat")
async def chat(req: ChatRequest):
    global index, metadata
    
    # Lazy load index if not loaded
    if index is None:
        if not load_data():
            raise HTTPException(status_code=503, detail="Index not ready. Please wait for indexing to complete.")

    try:
        # 1. Generate embedding for user query
        res_eng = ollama.embeddings(model='nomic-embed-text', prompt=req.message)
        query_embedding = np.array([res_eng['embedding']]).astype('float32')
        
        # 2. Search FAISS index for top 10 matches
        k = 10
        distances, indices = index.search(query_embedding, k)
        
        # 3. Retrieve movie details
        relevant_movies = metadata.iloc[indices[0]]
        
        # 4. Construct context for LLM
        context = ""
        top_movies_list = []
        for i, (_, row) in enumerate(relevant_movies.iterrows()):
            movie_info = {
                "title": row['Series_Title'],
                "year": row['Released_Year'],
                "genre": row['Genre'],
                "rating": row['IMDB_Rating'],
                "overview": row['Overview'],
                "director": row['Director'],
                "poster": row['Poster_Link']
            }
            top_movies_list.append(movie_info)
            context += f"- {row['Series_Title']} ({row['Released_Year']}): {row['Overview']}\n"

        # 5. Generate chat response using RAG context
        prompt = f"""
        You are 'Cinemabot', a premium AI movie expert. 
        Your goal is to help users find the perfect movie based on their request.
        
        Retrieve the following movies from your database as context:
        {context}
        
        Instructions:
        1. Start by directly addressing the user's request.
        2. Use the provided context to offer specific recommendations. 
        3. Explain WHY you are recommending these movies based on the user's criteria (e.g. genre, director, plot details).
        4. If the user mentions a specific person (like Christopher Nolan) or genre, prioritize those even if they are further down the list.
        5. Be conversational, insightful, and professional.
        6. DO NOT say 'Based on the context provided' or similar meta-phrases. Just speak as an expert.

        User Request: {req.message}
        """
        
        response = ollama.chat(model='llama3.2:latest', messages=[
            {'role': 'system', 'content': 'You are a highly knowledgeable and friendly movie recommendation expert.'},
            {'role': 'user', 'content': prompt}
        ])
        
        return {
            "reply": response['message']['content'],
            "movies": top_movies_list
        }
        
    except Exception as e:
        print(f"Error in chat endpoint: {e}")
        raise HTTPException(status_code=500, detail=str(e))

if __name__ == "__main__":
    import uvicorn
    uvicorn.run(app, host="0.0.0.0", port=8000)
