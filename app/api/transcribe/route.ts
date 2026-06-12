import { NextRequest, NextResponse } from "next/server";
import Groq from "groq-sdk";

export async function POST(req: NextRequest) {
  try {
    if (!process.env.GROQ_API_KEY) {
      return NextResponse.json(
        { error: "Server is missing GROQ_API_KEY. Add it to your .env.local file." },
        { status: 500 }
      );
    }

    // Initialize the Groq client using the server-side API key.
    // This key is NEVER exposed to the browser. Created here (not at
    // module scope) so the build doesn't fail when the key isn't set yet.
    const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

    const formData = await req.formData();
    const audioFile = formData.get("audio");

    if (!audioFile || !(audioFile instanceof File)) {
      return NextResponse.json(
        { error: "No audio file was provided in the request." },
        { status: 400 }
      );
    }

    const transcription = await groq.audio.transcriptions.create({
      file: audioFile,
      // "whisper-large-v3-turbo" is fast and great for near-real-time use.
      // Swap to "whisper-large-v3" if you want the highest accuracy instead.
      model: "whisper-large-v3-turbo",
      response_format: "json",
    });

    return NextResponse.json({ text: transcription.text });
  } catch (error: unknown) {
    console.error("Transcription error:", error);
    const message =
      error instanceof Error ? error.message : "Transcription failed.";
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
