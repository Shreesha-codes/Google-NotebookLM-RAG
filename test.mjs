import { GoogleGenerativeAI } from '@google/generative-ai';

const apiKey = 'AIzaSyARLNmVf7_plmfCiSwcikr4wh3hRnyFFv0';
const genAI = new GoogleGenerativeAI(apiKey);

async function test() {
  try {
    const model = genAI.getGenerativeModel({ model: "embedding-001" });
    const result = await model.embedContent("Hello world");
    console.log("Success embedding-001!", result.embedding.values.length);
  } catch(e) {
    console.error("Error embedding-001:", e.message);
  }
}
test();
