import pandas as pd
import ollama
import faiss
import numpy as np
import os
import pickle

# Using relative paths for the backend folder
BASE_DIR = os.path.dirname(os.path.abspath(__file__))
CSV_PATH = os.path.join(BASE_DIR, "..", "movie.csv.csv")
INDEX_PATH = os.path.join(BASE_DIR, "movie_index.faiss")
METADATA_PATH = os.path.join(BASE_DIR, "movie_metadata.pkl")

def load_and_preprocess():
    print(f"Loading data from {CSV_PATH}...")
    df = pd.read_csv(CSV_PATH)
    # Fill NaN values to avoid errors during string formatting
    df = df.fillna('')
    # Combine relevant text features into a single searchable string
    df['combined_text'] = df.apply(
        lambda x: f"Title: {x['Series_Title']}. Genre: {x['Genre']}. Director: {x['Director']}. Stars: {x['Star1']}, {x['Star2']}. Plot: {x['Overview']}", 
        axis=1
    )
    return df

def create_index(df):
    print(f"Embedding {len(df)} movies using Ollama (nomic-embed-text)...")
    embeddings = []
    
    for i, text in enumerate(df['combined_text']):
        try:
            response = ollama.embeddings(model='nomic-embed-text', prompt=text)
            embeddings.append(response['embedding'])
            if (i + 1) % 50 == 0:
                print(f"Progress: {i + 1}/{len(df)}")
        except Exception as e:
            print(f"Error embedding movie at index {i}: {e}")
            # Append zero vector as fallback to maintain index alignment
            dim = len(embeddings[0]) if embeddings else 768
            embeddings.append([0.0] * dim)
    
    embeddings = np.array(embeddings).astype('float32')
    dimension = embeddings.shape[1]
    
    print(f"Creating FAISS index with dimension {dimension}...")
    index = faiss.IndexFlatL2(dimension)
    index.add(embeddings)
    
    faiss.write_index(index, INDEX_PATH)
    # Save the dataframe metadata
    with open(METADATA_PATH, 'wb') as f:
        pickle.dump(df, f)
    
    print(f"Indexing complete. Index saved to {INDEX_PATH}")

if __name__ == "__main__":
    if not os.path.exists(INDEX_PATH):
        df = load_and_preprocess()
        create_index(df)
    else:
        print("Index already exists. Skipping.")
