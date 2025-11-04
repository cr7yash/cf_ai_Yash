export class TranslationSession {
  constructor(state, env) {
    this.state = state;
    this.env = env;
    this.sessions = new Map();
    this.webSockets = new Map();
  }

  async initializeSession(sessionId) {
    await this.state.storage.put(`session:${sessionId}`, {
      id: sessionId,
      createdAt: new Date().toISOString(),
      messages: [],
      settings: {
        sourceLanguage: 'auto',
        targetLanguage: 'en',
        voiceEnabled: true
      }
    });
  }

  async getSessionData(sessionId) {
    return await this.state.storage.get(`session:${sessionId}`);
  }

  async handleWebSocketConnection(ws) {
    const sessionId = this.extractSessionId(ws);
    
    this.webSockets.set(sessionId, ws);
    
    ws.addEventListener('message', async (event) => {
      try {
        const data = JSON.parse(event.data);
        await this.handleMessage(sessionId, data, ws);
      } catch (error) {
        console.error('WebSocket message error:', error);
        ws.send(JSON.stringify({ error: 'Invalid message format' }));
      }
    });

    ws.addEventListener('close', async () => {
      this.webSockets.delete(sessionId);
      await this.cleanupSession(sessionId);
    });

    ws.addEventListener('error', (error) => {
      console.error('WebSocket error:', error);
    });

    // Send welcome message
    ws.send(JSON.stringify({
      type: 'connected',
      sessionId: sessionId,
      timestamp: new Date().toISOString()
    }));
  }

  async handleMessage(sessionId, data, ws) {
    const session = await this.getSessionData(sessionId);
    
    switch (data.type) {
      case 'audio':
        await this.handleAudioData(sessionId, data.audio, session, ws);
        break;
      
      case 'text':
        await this.handleTextTranslation(sessionId, data.text, session, ws);
        break;
      
      case 'settings':
        await this.updateSettings(sessionId, data.settings, ws);
        break;
      
      case 'history':
        await this.sendTranslationHistory(sessionId, ws);
        break;
      
      default:
        ws.send(JSON.stringify({ error: 'Unknown message type' }));
    }
  }

  async handleAudioData(sessionId, audioData, session, ws) {
    try {
      // Step 1: Speech-to-text using Deepgram
      const transcription = await this.transcribeAudio(audioData);
      
      if (!transcription.text) {
        ws.send(JSON.stringify({
          type: 'transcription',
          text: '',
          confidence: 0
        }));
        return;
      }

      // Step 2: Translate the transcribed text
      const translation = await this.translateText(
        transcription.text,
        session.settings.sourceLanguage,
        session.settings.targetLanguage
      );

      // Step 3: Convert translation to speech if voice is enabled
      let audioUrl = null;
      if (session.settings.voiceEnabled && translation.translation) {
        audioUrl = await this.synthesizeSpeech(translation.translation, session.settings.targetLanguage);
      }

      // Step 4: Save to session history
      await this.saveTranslationMessage(sessionId, {
        type: 'translation',
        originalText: transcription.text,
        translatedText: translation.translation,
        sourceLanguage: session.settings.sourceLanguage,
        targetLanguage: session.settings.targetLanguage,
        audioUrl: audioUrl,
        timestamp: new Date().toISOString()
      });

      // Step 5: Send results back to client
      ws.send(JSON.stringify({
        type: 'translation_complete',
        originalText: transcription.text,
        translatedText: translation.translation,
        confidence: transcription.confidence,
        audioUrl: audioUrl,
        timestamp: new Date().toISOString()
      }));

    } catch (error) {
      console.error('Audio processing error:', error);
      ws.send(JSON.stringify({
        type: 'error',
        message: 'Failed to process audio'
      }));
    }
  }

  async handleTextTranslation(sessionId, text, session, ws) {
    try {
      const translation = await this.translateText(
        text,
        session.settings.sourceLanguage,
        session.settings.targetLanguage
      );

      let audioUrl = null;
      if (session.settings.voiceEnabled && translation.translation) {
        audioUrl = await this.synthesizeSpeech(translation.translation, session.settings.targetLanguage);
      }

      await this.saveTranslationMessage(sessionId, {
        type: 'translation',
        originalText: text,
        translatedText: translation.translation,
        sourceLanguage: session.settings.sourceLanguage,
        targetLanguage: session.settings.targetLanguage,
        audioUrl: audioUrl,
        timestamp: new Date().toISOString()
      });

      ws.send(JSON.stringify({
        type: 'translation_complete',
        originalText: text,
        translatedText: translation.translation,
        audioUrl: audioUrl,
        timestamp: new Date().toISOString()
      }));

    } catch (error) {
      console.error('Text translation error:', error);
      ws.send(JSON.stringify({
        type: 'error',
        message: 'Failed to translate text'
      }));
    }
  }

  async transcribeAudio(audioData) {
    // Using Deepgram for speech-to-text
    const response = await fetch('https://api.deepgram.com/v1/listen?model=nova-2&language=multi', {
      method: 'POST',
      headers: {
        'Authorization': `Token ${this.env.DEEPGRAM_API_KEY}`,
        'Content-Type': 'audio/wav'
      },
      body: audioData
    });

    const result = await response.json();
    
    if (result.results && result.results.channels && result.results.channels[0]) {
      const alternative = result.results.channels[0].alternatives[0];
      return {
        text: alternative.transcript,
        confidence: alternative.confidence
      };
    }
    
    return { text: '', confidence: 0 };
  }

  async translateText(text, sourceLanguage, targetLanguage) {
    if (sourceLanguage === targetLanguage) {
      return { translation: text };
    }

    const messages = [
      {
        role: "system",
        content: `You are a professional translator. Translate the given text from ${sourceLanguage} to ${targetLanguage}. Provide only the translation without explanation. Maintain the original tone and context.`
      },
      {
        role: "user",
        content: text
      }
    ];

    const response = await this.env.AI.run("@cf/meta/llama-3-8b-instruct", {
      messages,
      max_tokens: 1000,
      temperature: 0.3
    });

    return { translation: response.response };
  }

  async synthesizeSpeech(text, language) {
    // Using ElevenLabs for text-to-speech
    const voiceId = this.getVoiceIdForLanguage(language);
    
    const response = await fetch(`https://api.elevenlabs.io/v1/text-to-speech/${voiceId}`, {
      method: 'POST',
      headers: {
        'Accept': 'audio/mpeg',
        'Content-Type': 'application/json',
        'xi-api-key': this.env.ELEVENLABS_API_KEY
      },
      body: JSON.stringify({
        text: text,
        model_id: 'eleven_multilingual_v2',
        voice_settings: {
          stability: 0.5,
          similarity_boost: 0.5
        }
      })
    });

    if (response.ok) {
      const audioBlob = await response.blob();
      // Store audio temporarily and return URL
      const audioId = crypto.randomUUID();
      await this.state.storage.put(`audio:${audioId}`, audioBlob);
      return `/audio/${audioId}`;
    }
    
    return null;
  }

  getVoiceIdForLanguage(language) {
    const voiceMap = {
      'en': 'rachel',
      'es': 'bella',
      'fr': 'emilie',
      'de': 'hans',
      'it': 'bella',
      'pt': 'daniel',
      'ru': 'adam',
      'ja': 'mizuki',
      'ko': 'choi',
      'zh': 'zhiyu'
    };
    
    return voiceMap[language] || 'rachel';
  }

  async updateSettings(sessionId, settings, ws) {
    const session = await this.getSessionData(sessionId);
    session.settings = { ...session.settings, ...settings };
    await this.state.storage.put(`session:${sessionId}`, session);
    
    ws.send(JSON.stringify({
      type: 'settings_updated',
      settings: session.settings
    }));
  }

  async sendTranslationHistory(sessionId, ws) {
    const session = await this.getSessionData(sessionId);
    ws.send(JSON.stringify({
      type: 'history',
      messages: session.messages || []
    }));
  }

  async saveTranslationMessage(sessionId, message) {
    const session = await this.getSessionData(sessionId);
    if (!session.messages) {
      session.messages = [];
    }
    session.messages.push(message);
    
    // Keep only last 100 messages
    if (session.messages.length > 100) {
      session.messages = session.messages.slice(-100);
    }
    
    await this.state.storage.put(`session:${sessionId}`, session);
  }

  async cleanupSession(sessionId) {
    // Clean up temporary audio files
    const list = await this.state.storage.list();
    for (const key of list.keys) {
      if (key.name.startsWith('audio:')) {
        await this.state.storage.delete(key.name);
      }
    }
  }

  extractSessionId(ws) {
    // This would be implemented based on how you track sessions
    // For now, return a generated ID
    return crypto.randomUUID();
  }
}
