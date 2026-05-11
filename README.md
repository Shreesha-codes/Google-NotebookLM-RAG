# NotebookLM Clone (RAG Application)

This is a full-stack Retrieval-Augmented Generation (RAG) web application built to mimic Google's NotebookLM. It allows users to upload custom documents (PDF or plain text), processes them entirely in the browser using the Gemini API and a local Vector Database, and allows users to ask natural language questions grounded exclusively in the provided text.

## 🚀 Features
* **Document Ingestion:** Drag and drop PDF or TXT files.
* **Intelligent Processing:** Automatically extracts, cleans, and chunks text.
* **Vector Database:** Utilizes a custom `LocalVectorDB` class to store embeddings and perform Cosine Similarity search.
* **Grounded Answers:** Uses Google Gemini (`gemini-2.5-flash`) with strict system prompts to answer questions based *only* on the retrieved context, preventing LLM hallucinations.
* **Source Citations:** Every answer cites the exact text chunks used as context.

## 🏗️ Architecture & RAG Pipeline

This project implements a complete end-to-end RAG pipeline:

1. **Ingestion:** Files are uploaded locally. `pdfjs-dist` is used to parse PDF files in the browser and extract raw text.
2. **Chunking:** The raw text is passed through an overlapping chunking algorithm (see below).
3. **Embedding:** Each text chunk is sent to the Gemini API (`gemini-embedding-2`) to generate a dense mathematical vector.
4. **Storage:** Vectors and their corresponding text chunks are stored in a custom `LocalVectorDB` instance.
5. **Retrieval:** When a user asks a question, the query is embedded, and the vector database performs a **Cosine Similarity** search to retrieve the top 3 most relevant chunks.
6. **Generation:** The retrieved chunks are injected into a strict system prompt and sent to `gemini-2.5-flash` to synthesize a grounded answer.

## 🧩 Chunking Strategy

To ensure optimal context retrieval without losing semantic meaning, this project uses a **Fixed-Size Overlapping Chunking Strategy**.

* **Chunk Size:** ~500 characters
* **Overlap:** 50 characters

**Why this strategy?**
Breaking the document into 500-character chunks provides enough granularity for the vector search to find highly specific information. The 50-character overlap prevents sentences or important concepts from being cut perfectly in half at the chunk boundaries, ensuring the LLM always receives full, coherent context.

## 🛠️ Tech Stack
* **Frontend:** React (Vite)
* **Styling:** Vanilla CSS (Dark Editorial Aesthetic)
* **LLM & Embeddings:** Google Gemini API (`@google/generative-ai`)
* **Vector Database:** Local in-memory Vector DB with Cosine Similarity search
* **PDF Parsing:** `pdfjs-dist`

## 💻 Local Setup Instructions

1. Clone the repository
2. Install dependencies:
   ```bash
   npm install
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
4. Open `http://localhost:5173/` in your browser.
5. Enter your Google Gemini API Key and start uploading documents!
