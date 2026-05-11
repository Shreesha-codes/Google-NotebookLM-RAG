import React, { useState, useRef, useEffect } from 'react';
import * as pdfjsLib from 'pdfjs-dist';
import { GoogleGenerativeAI } from '@google/generative-ai';
import { LocalVectorDB } from './lib/vectorDb';

// Configure PDF.js worker
pdfjsLib.GlobalWorkerOptions.workerSrc = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';

// Initialize our local vector database
const vectorDb = new LocalVectorDB();

function chunkText(text, chunkSize = 500, overlap = 50) {
  const chunks = [];
  let i = 0;
  while (i < text.length) {
    chunks.push(text.slice(i, i + chunkSize));
    i += chunkSize - overlap;
  }
  return chunks;
}

export default function App() {
  const [apiKey, setApiKey] = useState('');
  const [file, setFile] = useState(null);
  const [chunks, setChunks] = useState([]);
  const [status, setStatus] = useState('idle'); // idle, processing, ready, error
  const [statusMsg, setStatusMsg] = useState('');
  
  const [messages, setMessages] = useState([]);
  const [input, setInput] = useState('');
  const [isAnswering, setIsAnswering] = useState(false);
  
  const chatEndRef = useRef(null);
  const fileInputRef = useRef(null);
  const [dragActive, setDragActive] = useState(false);

  useEffect(() => {
    chatEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isAnswering]);

  // Helper: Get initialized Gemini client
  const getGeminiClient = () => {
    if (!apiKey) throw new Error("Please enter your Gemini API Key.");
    return new GoogleGenerativeAI(apiKey);
  };

  // INGESTION & EMBEDDING
  const processDocument = async (selectedFile) => {
    if (!apiKey) {
      alert("Please enter your Gemini API key first.");
      return;
    }
    
    setStatus('processing');
    setStatusMsg('Extracting text...');
    try {
      let fullText = '';
      if (selectedFile.type === 'application/pdf') {
        const arrayBuffer = await selectedFile.arrayBuffer();
        const pdf = await pdfjsLib.getDocument({ data: arrayBuffer }).promise;
        for (let i = 1; i <= pdf.numPages; i++) {
          setStatusMsg(`Extracting page ${i}/${pdf.numPages}...`);
          const page = await pdf.getPage(i);
          const textContent = await page.getTextContent();
          fullText += textContent.items.map(item => item.str).join(' ') + '\n';
        }
      } else {
        fullText = await selectedFile.text();
      }
      
      setStatusMsg('Chunking text...');
      const newChunks = chunkText(fullText, 500, 50);
      setChunks(newChunks);
      
      setStatusMsg('Generating embeddings & Storing in Vector DB...');
      const genAI = getGeminiClient();
      const embeddingModel = genAI.getGenerativeModel({ model: "gemini-embedding-2" });
      
      vectorDb.clear(); // Clear previous document vectors
      
      // Batch embedding generation (Gemini allows generating embeddings)
      for (let i = 0; i < newChunks.length; i++) {
        setStatusMsg(`Embedding chunk ${i + 1}/${newChunks.length}...`);
        const result = await embeddingModel.embedContent(newChunks[i]);
        const embedding = result.embedding.values;
        // Store in our vector database
        vectorDb.add(newChunks[i], embedding);
        
        // Slight delay to avoid rate limits on free tier
        if (i % 5 === 0) await new Promise(r => setTimeout(r, 500));
      }

      setFile(selectedFile);
      setStatus('ready');
      setStatusMsg('');
    } catch (err) {
      console.error(err);
      setStatus('error');
      setStatusMsg(`Error: ${err.message}`);
    }
  };

  const onDrag = (e) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setDragActive(true);
    } else if (e.type === 'dragleave') {
      setDragActive(false);
    }
  };

  const onDrop = (e) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      processDocument(e.dataTransfer.files[0]);
    }
  };

  // RETRIEVAL & GENERATION
  const handleAsk = async (e) => {
    e?.preventDefault();
    if (!input.trim() || !apiKey || chunks.length === 0 || isAnswering) return;
    
    const userMsg = input.trim();
    setInput('');
    const newMessages = [...messages, { role: 'user', content: userMsg }];
    setMessages(newMessages);
    setIsAnswering(true);
    
    try {
      const genAI = getGeminiClient();
      
      // 1. Embed the query
      const embeddingModel = genAI.getGenerativeModel({ model: "gemini-embedding-2" });
      const queryResult = await embeddingModel.embedContent(userMsg);
      const queryVector = queryResult.embedding.values;
      
      // 2. Retrieve most relevant chunks from Vector DB
      const searchResults = vectorDb.search(queryVector, 3);
      const topChunks = searchResults.map(res => res.text);
      
      // 3. Generate Answer using context
      const generativeModel = genAI.getGenerativeModel({ model: "gemini-2.5-flash" });
      
      const systemPrompt = `You are a helpful assistant answering questions based ONLY on the provided context. 
If the answer is not contained in the context, say "I cannot answer this based on the provided document." 
Do not use outside knowledge.

CONTEXT:
${topChunks.map((c, i) => `[Source ${i + 1}]:\n${c}\n`).join('\n')}`;

      // Build history for Gemini
      const history = newMessages.slice(0, -1).map(m => ({
        role: m.role === 'assistant' ? 'model' : 'user',
        parts: [{ text: m.content }]
      }));
      
      const chat = generativeModel.startChat({
        history: history,
        systemInstruction: { role: "system", parts: [{ text: systemPrompt }] }
      });

      const response = await chat.sendMessage([{ text: userMsg }]);
      const answerText = response.response.text();
      
      setMessages([...newMessages, { 
        role: 'assistant', 
        content: answerText,
        sources: topChunks
      }]);
    } catch (err) {
      setMessages([...newMessages, { role: 'assistant', content: `Error: ${err.message}` }]);
    } finally {
      setIsAnswering(false);
    }
  };

  return (
    <div className="app-container">
      {/* LEFT PANEL */}
      <div className="sidebar">
        <div className="brand">
          <h1>NotebookLM</h1>
          <p>React + Vector DB + Gemini</p>
        </div>

        <div className="api-key-container">
          <label>Google Gemini API Key</label>
          <input 
            type="password" 
            className="input-field" 
            placeholder="AIzaSy..." 
            value={apiKey}
            onChange={(e) => setApiKey(e.target.value)}
          />
        </div>

        <div 
          className={`upload-zone ${dragActive ? 'drag-active' : ''}`}
          onDragEnter={onDrag}
          onDragLeave={onDrag}
          onDragOver={onDrag}
          onDrop={onDrop}
          onClick={() => fileInputRef.current?.click()}
        >
          {status === 'ready' && file ? (
            <>
              <div className="upload-icon" style={{ color: '#4ade80' }}>✓</div>
              <div className="upload-text" style={{ color: '#4ade80' }}>File Uploaded successfully</div>
              <div className="upload-subtext" style={{ maxWidth: '100%', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</div>
            </>
          ) : (
            <>
              <div className="upload-icon">📄</div>
              <div className="upload-text">Upload Source Document</div>
              <div className="upload-subtext">Drag & drop a PDF or .txt file here</div>
            </>
          )}
          <input 
            type="file" 
            ref={fileInputRef} 
            style={{ display: 'none' }} 
            accept=".pdf,.txt"
            onChange={(e) => {
              if (e.target.files && e.target.files[0]) {
                processDocument(e.target.files[0]);
              }
            }}
          />
        </div>

        {status === 'processing' && (
          <div className="status-indicator">
            <div className="spinner"></div>
            {statusMsg}
          </div>
        )}

        {status === 'error' && (
          <div className="status-indicator" style={{ color: '#ef4444', alignItems: 'flex-start' }}>
            <span>❌</span>
            <span style={{ wordBreak: 'break-word' }}>{statusMsg}</span>
          </div>
        )}

        {status === 'ready' && file && (
          <div className="doc-info">
            <div className="doc-info-title">Document Indexed in Vector DB</div>
            <div className="doc-stat">
              <span className="doc-stat-label">File</span>
              <span style={{ maxWidth: '200px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={file.name}>
                {file.name}
              </span>
            </div>
            <div className="doc-stat">
              <span className="doc-stat-label">Chunks Stored</span>
              <span>{chunks.length} vectors</span>
            </div>
          </div>
        )}
      </div>

      {/* RIGHT PANEL */}
      <div className="chat-panel">
        <div className="chat-history">
          {messages.length === 0 ? (
            <div className="message assistant" style={{ opacity: 0.5 }}>
              <div className="msg-bubble">
                Welcome to NotebookLM. Enter your Gemini API Key, upload a document on the left, and wait for it to be indexed in the local Vector DB. Then ask me anything about it.
              </div>
            </div>
          ) : (
            messages.map((msg, i) => (
              <div key={i} className={`message ${msg.role}`}>
                <div className="msg-bubble">
                  {msg.content}
                </div>
                {msg.sources && msg.sources.length > 0 && (
                  <div className="sources-container">
                    <div className="sources-title">Retrieved Sources (Vector Search):</div>
                    {msg.sources.map((src, j) => (
                      <div key={j} className="source-chunk">
                        {src}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))
          )}
          
          {isAnswering && (
             <div className="message assistant">
               <div className="status-indicator" style={{ padding: '16px 0' }}>
                 <div className="spinner"></div>
                 Running vector search & generating answer...
               </div>
             </div>
          )}
          <div ref={chatEndRef} />
        </div>

        <div className="chat-input-area">
          <form className="chat-input-wrapper" onSubmit={handleAsk}>
            <input 
              type="text" 
              className="chat-input" 
              placeholder={status === 'ready' ? "Ask a question about the document..." : "Upload a document to start asking questions"}
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={status !== 'ready' || isAnswering}
            />
            <button type="submit" className="send-btn" disabled={status !== 'ready' || isAnswering || !input.trim()}>
              ➤
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
