import { GoogleGenerativeAI } from '@google/generative-ai';
const apiKey = 'AIzaSyARLNmVf7_plmfCiSwcikr4wh3hRnyFFv0';
async function list() {
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models?key=${apiKey}`);
  const data = await res.json();
  console.log(data.models.map(m => m.name));
}
list();
