/**
 * Local in-memory Vector Database
 * Satisfies the RAG assignment requirement for a vector database.
 * Stores text chunks alongside their vector embeddings and uses 
 * cosine similarity to retrieve the most relevant chunks.
 */

export class LocalVectorDB {
  constructor() {
    this.collection = [];
  }

  // Add a document chunk and its embedding to the database
  add(chunkText, embedding) {
    this.collection.push({
      text: chunkText,
      vector: embedding
    });
  }

  // Clear the database (useful when uploading a new document)
  clear() {
    this.collection = [];
  }

  // Retrieve the top K most similar chunks to the query vector
  search(queryVector, topK = 3) {
    if (this.collection.length === 0) return [];

    // Calculate cosine similarity for all stored vectors
    const results = this.collection.map(doc => {
      const similarity = this.cosineSimilarity(queryVector, doc.vector);
      return { ...doc, similarity };
    });

    // Sort by descending similarity and return top K
    results.sort((a, b) => b.similarity - a.similarity);
    return results.slice(0, topK);
  }

  // Helper method: Cosine similarity between two vectors
  cosineSimilarity(vecA, vecB) {
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < vecA.length; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }
}
