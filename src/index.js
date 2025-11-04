import { TranslationSession } from './TranslationSession';

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    
    // CORS headers
    const corsHeaders = {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization',
    };

    if (request.method === 'OPTIONS') {
      return new Response(null, { headers: corsHeaders });
    }

    try {
      switch (url.pathname) {
        case '/':
        case '/index.html':
          return serveFrontend();
        
        case '/health':
          return new Response(JSON.stringify({ 
            status: 'healthy',
            timestamp: new Date().toISOString(),
            version: '1.0.0'
          }), {
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        
        case '/translate':
          return handleTranslation(request, env);
        
        case '/session':
          if (request.method === 'POST') {
            return createTranslationSession(env);
          }
          if (request.method === 'GET') {
            return getTranslationSession(request, env);
          }
          return new Response(JSON.stringify({ 
            error: 'Method not allowed for /session. Use GET or POST.' 
          }), {
            status: 405,
            headers: { ...corsHeaders, 'Content-Type': 'application/json' }
          });
        
        case '/websocket':
          return handleWebSocket(request, env);
        
        default:
          return new Response(JSON.stringify({ 
            error: 'Endpoint not found',
            availableEndpoints: [
              'GET / - Frontend application',
              'GET /health - Health check endpoint',
              'POST /translate - Translate text',
              'POST /session - Create translation session',
              'GET /session?session={id} - Get session data',
              'GET /websocket?session={id} - WebSocket connection'
            ]
          }), { 
            status: 404, 
            headers: { ...corsHeaders, 'Content-Type': 'application/json' } 
          });
      }
    } catch (error) {
      console.error('Error:', error);
      return new Response(JSON.stringify({ error: error.message }), {
        status: 500,
        headers: { ...corsHeaders, 'Content-Type': 'application/json' }
      });
    }
  }
};

export { TranslationSession };

async function serveFrontend() {
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Real-Time Translation Service</title>
    <script src="https://cdn.tailwindcss.com"></script>
    <link rel="stylesheet" href="https://cdnjs.cloudflare.com/ajax/libs/font-awesome/6.4.0/css/all.min.css">
</head>
<body class="bg-gradient-to-br from-blue-50 to-indigo-100 min-h-screen">
    <div class="container mx-auto px-4 py-8 max-w-6xl">
        <!-- Header -->
        <header class="text-center mb-8">
            <h1 class="text-4xl font-bold text-gray-800 mb-2">
                <i class="fas fa-language mr-2"></i>
                Real-Time Translation Service
            </h1>
            <p class="text-gray-600">Translate voice and text in real-time using AI</p>
        </header>

        <!-- Main Content -->
        <main class="grid lg:grid-cols-2 gap-8">
            <!-- Input Section -->
            <section class="bg-white rounded-xl shadow-lg p-6">
                <h2 class="text-2xl font-semibold mb-4 text-gray-800">
                    <i class="fas fa-microphone mr-2"></i>Input
                </h2>
                
                <!-- Language Selection -->
                <div class="mb-6">
                    <label class="block text-sm font-medium text-gray-700 mb-2">Source Language</label>
                    <select id="sourceLanguage" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                        <option value="en">English</option>
                        <option value="fr">French</option>
                        <option value="de">German</option>
                        <option value="it">Italian</option>
                        <option value="pt">Portuguese</option>
                        <option value="ru">Russian</option>
                        <option value="ja">Japanese</option>
                        <option value="ko">Korean</option>
                    </select>
                </div>

                <!-- Voice Input -->
                <div class="mb-6">
                    <button id="voiceBtn" class="w-full bg-blue-500 hover:bg-blue-600 text-white font-medium py-3 px-4 rounded-lg transition duration-200">
                        <i class="fas fa-microphone mr-2"></i>
                        <span id="voiceBtnText">Start Voice Input</span>
                    </button>
                    <div id="voiceStatus" class="mt-2 text-sm text-gray-600"></div>
                </div>

                <!-- Text Input -->
                <div class="mb-6">
                    <label class="block text-sm font-medium text-gray-700 mb-2">Or type your message:</label>
                    <textarea id="textInput" rows="4" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent" placeholder="Enter text to translate..."></textarea>
                </div>

                <!-- Translate Button -->
                <button id="translateBtn" class="w-full bg-green-500 hover:bg-green-600 text-white font-medium py-2 px-4 rounded-lg transition duration-200">
                    <i class="fas fa-language mr-2"></i>Translate Text
                </button>
            </section>

            <!-- Output Section -->
            <section class="bg-white rounded-xl shadow-lg p-6">
                <h2 class="text-2xl font-semibold mb-4 text-gray-800">
                    <i class="fas fa-globe mr-2"></i>Translation
                </h2>
                
                <!-- Target Language -->
                <div class="mb-6">
                    <label class="block text-sm font-medium text-gray-700 mb-2">Target Language</label>
                    <select id="targetLanguage" class="w-full px-3 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent">
                        <option value="fr">French</option>
                        <option value="en">English</option>
                        <option value="de">German</option>
                        <option value="it">Italian</option>
                        <option value="pt">Portuguese</option>
                        <option value="ru">Russian</option>
                        <option value="ja">Japanese</option>
                        <option value="ko">Korean</option>
                    </select>
                </div>

                <!-- Translation Result -->
                <div class="mb-6">
                    <div class="bg-gray-50 rounded-lg p-4 min-h-[120px]">
                        <div id="originalText" class="text-gray-700 mb-2"></div>
                        <div class="border-t pt-2">
                            <div id="translatedText" class="text-lg font-medium text-gray-900"></div>
                        </div>
                    </div>
                </div>

                <!-- Voice Output -->
                <div class="mb-6">
                    <button id="playBtn" class="w-full bg-purple-500 hover:bg-purple-600 text-white font-medium py-2 px-4 rounded-lg transition duration-200 disabled:opacity-50 disabled:cursor-not-allowed" disabled>
                        <i class="fas fa-play mr-2"></i>Play Translation
                    </button>
                </div>

                <!-- Settings -->
                <div class="border-t pt-4">
                    <h3 class="text-lg font-medium mb-3 text-gray-800">Settings</h3>
                    <label class="flex items-center">
                        <input type="checkbox" id="voiceEnabled" checked class="mr-2">
                        <span class="text-sm text-gray-700">Enable voice output</span>
                    </label>
                </div>
            </section>
        </main>

        <!-- History Section -->
        <section class="mt-8 bg-white rounded-xl shadow-lg p-6">
            <h2 class="text-2xl font-semibold mb-4 text-gray-800">
                <i class="fas fa-history mr-2"></i>Translation History
            </h2>
            <div id="history" class="space-y-3 max-h-64 overflow-y-auto">
                <p class="text-gray-500 text-center">No translations yet</p>
            </div>
        </section>
    </div>

    <script>
        class TranslationApp {
            constructor() {
                this.sessionId = null;
                this.translationHistory = [];
                this.currentTranslation = null;
                this.recognition = null;
                this.isRecording = false;
                
                this.initializeElements();
                this.initializeVoiceRecognition();
                this.bindEvents();
            }

            initializeElements() {
                this.voiceBtn = document.getElementById('voiceBtn');
                this.translateBtn = document.getElementById('translateBtn');
                this.playBtn = document.getElementById('playBtn');
                
                this.sourceLanguage = document.getElementById('sourceLanguage');
                this.targetLanguage = document.getElementById('targetLanguage');
                this.textInput = document.getElementById('textInput');
                this.voiceEnabled = document.getElementById('voiceEnabled');
                
                this.voiceBtnText = document.getElementById('voiceBtnText');
                this.voiceStatus = document.getElementById('voiceStatus');
                this.originalText = document.getElementById('originalText');
                this.translatedText = document.getElementById('translatedText');
                this.history = document.getElementById('history');
            }

            initializeVoiceRecognition() {
                // Check if browser supports speech recognition
                const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
                
                if (!SpeechRecognition) {
                    this.voiceStatus.innerHTML = '<span class="text-yellow-600"><i class="fas fa-exclamation-triangle mr-1"></i>Voice recognition is not supported in your browser. Please use Chrome or Edge.</span>';
                    this.voiceBtn.disabled = true;
                    return;
                }

                // Test if speech recognition works by attempting to start it briefly
                this.testSpeechRecognition();
            }

            testSpeechRecognition() {
                const testRecognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
                let testCompleted = false;
                
                testRecognition.onstart = () => {
                    // If we get here, speech recognition is available
                    testCompleted = true;
                    testRecognition.stop();
                    this.setupWorkingSpeechRecognition();
                };
                
                testRecognition.onerror = (event) => {
                    if (!testCompleted) {
                        console.log('Speech recognition test failed:', event.error);
                        this.disableVoiceRecognition(event.error);
                    }
                };
                
                testRecognition.onend = () => {
                    if (!testCompleted) {
                        console.log('Speech recognition test ended without success');
                        this.disableVoiceRecognition('service-unavailable');
                    }
                };
                
                try {
                    testRecognition.start();
                } catch (error) {
                    console.log('Speech recognition test failed to start:', error);
                    this.disableVoiceRecognition('start-failed');
                }
            }

            disableVoiceRecognition(error) {
                let message = 'Voice recognition is not available in this environment.';
                
                if (error === 'network' || error === 'service-not-allowed') {
                    message = 'Voice recognition requires network access to external services. Please use text input for reliable translation.';
                } else if (error === 'start-failed') {
                    message = 'Voice recognition failed to initialize. Please use text input instead.';
                }
                
                this.voiceStatus.innerHTML = '<span class="text-orange-600"><i class="fas fa-microphone-slash mr-1"></i>' + message + '</span>';
                this.voiceBtn.disabled = true;
                this.voiceBtn.innerHTML = '<i class="fas fa-microphone-slash mr-2"></i><span>Voice Input Unavailable</span>';
                this.voiceBtn.classList.remove('bg-blue-500', 'hover:bg-blue-600');
                this.voiceBtn.classList.add('bg-gray-400', 'cursor-not-allowed');
            }

            setupWorkingSpeechRecognition() {
                // Speech recognition is available, set it up normally
                this.voiceStatus.innerHTML = '<span class="text-green-600"><i class="fas fa-check-circle mr-1"></i>Voice recognition is ready! Click the microphone to start.</span>';
                
                this.recognition = new (window.SpeechRecognition || window.webkitSpeechRecognition)();
                this.recognition.continuous = false;
                this.recognition.interimResults = true;
                this.recognition.lang = 'en-US'; // Default language

                // Set up recognition event handlers
                this.recognition.onstart = () => {
                    this.isRecording = true;
                    this.voiceBtn.classList.remove('bg-blue-500', 'hover:bg-blue-600');
                    this.voiceBtn.classList.add('bg-red-500', 'hover:bg-red-600');
                    this.voiceBtnText.textContent = 'Stop Recording';
                    this.voiceStatus.innerHTML = '<span class="text-green-600"><i class="fas fa-microphone-alt mr-1"></i>Listening... Speak now!</span>';
                };

                this.recognition.onresult = (event) => {
                    let finalTranscript = '';
                    let interimTranscript = '';

                    for (let i = event.resultIndex; i < event.results.length; i++) {
                        const transcript = event.results[i][0].transcript;
                        if (event.results[i].isFinal) {
                            finalTranscript += transcript;
                        } else {
                            interimTranscript += transcript;
                        }
                    }

                    if (interimTranscript) {
                        this.voiceStatus.innerHTML = '<span class="text-blue-600"><i class="fas fa-microphone-alt mr-1"></i>Listening: "' + interimTranscript + '"</span>';
                    }

                    if (finalTranscript) {
                        this.textInput.value = finalTranscript;
                        this.voiceStatus.innerHTML = '<span class="text-green-600"><i class="fas fa-check mr-1"></i>Recording complete! Translating...</span>';
                        // Auto-translate after voice input
                        setTimeout(() => this.translateText(), 500);
                    }
                };

                this.recognition.onerror = (event) => {
                    console.error('Speech recognition error:', event.error);
                    let errorMessage = 'Voice recognition error';
                    let showFallback = false;
                    
                    switch(event.error) {
                        case 'no-speech':
                            errorMessage = 'No speech detected. Please try again.';
                            break;
                        case 'audio-capture':
                            errorMessage = 'Microphone not available. Please check permissions.';
                            break;
                        case 'not-allowed':
                            errorMessage = 'Microphone access denied. Please allow microphone access.';
                            break;
                        case 'network':
                            errorMessage = 'Network error: Speech recognition service unavailable. This is common in development environments.';
                            showFallback = true;
                            break;
                        case 'service-not-allowed':
                            errorMessage = 'Speech recognition service not allowed. Please try text input instead.';
                            showFallback = true;
                            break;
                        default:
                            errorMessage = 'Error: ' + event.error + '. Speech recognition may not be available in this environment.';
                            showFallback = true;
                    }
                    
                    if (showFallback) {
                        this.voiceStatus.innerHTML = '<span class="text-orange-600"><i class="fas fa-exclamation-triangle mr-1"></i>' + errorMessage + '<br><small>Tip: Use text input for reliable translation.</small></span>';
                    } else {
                        this.voiceStatus.innerHTML = '<span class="text-red-600"><i class="fas fa-exclamation-triangle mr-1"></i>' + errorMessage + '</span>';
                    }
                    this.resetVoiceButton();
                };

                this.recognition.onend = () => {
                    this.resetVoiceButton();
                };
            }

            resetVoiceButton() {
                if (!this.recognition) return; // Voice recognition was disabled
                
                this.isRecording = false;
                this.voiceBtn.classList.remove('bg-red-500', 'hover:bg-red-600');
                this.voiceBtn.classList.add('bg-blue-500', 'hover:bg-blue-600');
                this.voiceBtnText.textContent = 'Start Voice Input';
                
                // Clear status after a delay unless there's an error
                if (!this.voiceStatus.innerHTML.includes('error') && !this.voiceStatus.innerHTML.includes('Warning') && !this.voiceStatus.innerHTML.includes('service')) {
                    setTimeout(() => {
                        if (!this.voiceStatus.innerHTML.includes('error') && this.voiceStatus.innerHTML.includes('ready')) {
                            this.voiceStatus.innerHTML = '<span class="text-green-600"><i class="fas fa-check-circle mr-1"></i>Voice recognition is ready! Click the microphone to start.</span>';
                        }
                    }, 3000);
                }
            }

            bindEvents() {
                this.translateBtn.addEventListener('click', () => this.translateText());
                this.voiceBtn.addEventListener('click', () => this.handleVoiceButton());
                this.playBtn.addEventListener('click', () => this.playTranslation());
                
                this.sourceLanguage.addEventListener('change', () => this.updateSettings());
                this.targetLanguage.addEventListener('change', () => this.updateSettings());
                this.voiceEnabled.addEventListener('change', () => this.updateSettings());

                // Initialize speech synthesis voices
                if ('speechSynthesis' in window) {
                    // Load voices when they're ready
                    if (speechSynthesis.onvoiceschanged !== undefined) {
                        speechSynthesis.onvoiceschanged = () => {
                            this.voices = speechSynthesis.getVoices();
                        };
                    }
                    // Initial load
                    this.voices = speechSynthesis.getVoices();
                }
            }

            async translateText() {
                const text = this.textInput.value.trim();
                const sourceLanguage = this.sourceLanguage.value;
                const targetLanguage = this.targetLanguage.value;

                if (!text) {
                    this.showError('Please enter text to translate');
                    return;
                }

                this.translateBtn.disabled = true;
                this.translateBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Translating...';

                try {
                    const response = await fetch('/translate', {
                        method: 'POST',
                        headers: {
                            'Content-Type': 'application/json',
                        },
                        body: JSON.stringify({
                            text,
                            sourceLanguage,
                            targetLanguage
                        })
                    });

                    const data = await response.json();

                    if (response.ok) {
                        this.displayTranslation(data);
                        this.addToHistory(data);
                    } else {
                        this.showError(data.error || 'Translation failed');
                    }
                } catch (error) {
                    this.showError('Network error: ' + error.message);
                } finally {
                    this.translateBtn.disabled = false;
                    this.translateBtn.innerHTML = '<i class="fas fa-language mr-2"></i>Translate Text';
                }
            }

            displayTranslation(data) {
                this.originalText.textContent = data.sourceText;
                this.translatedText.textContent = data.translation;
                this.currentTranslation = data.translation;
                this.playBtn.disabled = !this.voiceEnabled.checked || !data.translation;
            }

            addToHistory(data) {
                this.translationHistory.unshift({
                    original: data.sourceText,
                    translated: data.translation,
                    sourceLanguage: data.sourceLanguage,
                    targetLanguage: data.targetLanguage,
                    timestamp: new Date().toLocaleTimeString()
                });

                this.updateHistoryDisplay();
            }

            updateHistoryDisplay() {
                if (this.translationHistory.length === 0) {
                    this.history.innerHTML = '<p class="text-gray-500 text-center">No translations yet</p>';
                    return;
                }

                this.history.innerHTML = this.translationHistory.map(item => 
                    '<div class="bg-gray-50 rounded-lg p-3">' +
                        '<div class="flex justify-between items-start mb-1">' +
                            '<span class="text-xs text-gray-500">' + item.timestamp + '</span>' +
                            '<span class="text-xs text-gray-500">' + item.sourceLanguage + ' → ' + item.targetLanguage + '</span>' +
                        '</div>' +
                        '<div class="text-sm text-gray-700 mb-1">"' + item.original + '"</div>' +
                        '<div class="text-sm font-medium text-gray-900">"' + item.translated + '"</div>' +
                    '</div>'
                ).join('');
            }

            handleVoiceButton() {
                if (!this.recognition) {
                    // Voice recognition is disabled, show helpful message
                    this.voiceStatus.innerHTML = '<span class="text-orange-600"><i class="fas fa-info-circle mr-1"></i>Voice recognition is not available. Please use the text input field below for translation.</span>';
                    return;
                }

                if (this.isRecording) {
                    // Stop recording
                    this.recognition.stop();
                } else {
                    // Start recording
                    try {
                        // Update recognition language based on source language selection
                        const languageMap = {
                            'en': 'en-US',
                            'fr': 'fr-FR',
                            'de': 'de-DE',
                            'it': 'it-IT',
                            'pt': 'pt-BR',
                            'ru': 'ru-RU',
                            'ja': 'ja-JP',
                            'ko': 'ko-KR'
                        };
                        
                        this.recognition.lang = languageMap[this.sourceLanguage.value] || 'en-US';
                        this.recognition.start();
                    } catch (error) {
                        console.error('Failed to start recognition:', error);
                        this.voiceStatus.innerHTML = '<span class="text-red-600"><i class="fas fa-exclamation-triangle mr-1"></i>Failed to start voice recognition. Please try again.</span>';
                    }
                }
            }

            async playTranslation() {
                if (!this.currentTranslation || !this.voiceEnabled.checked) {
                    return;
                }

                // Check if browser supports speech synthesis
                if (!('speechSynthesis' in window)) {
                    this.showError('Text-to-speech is not supported in your browser');
                    return;
                }

                try {
                    // Cancel any ongoing speech
                    window.speechSynthesis.cancel();

                    // Create new speech utterance
                    const utterance = new SpeechSynthesisUtterance(this.currentTranslation);
                    
                    // Get available voices and select appropriate one for target language
                    const voices = window.speechSynthesis.getVoices();
                    const targetLanguage = this.targetLanguage.value;
                    
                    // Try to find a voice for the target language
                    const languageVoice = voices.find(voice => 
                        voice.lang.startsWith(targetLanguage) || 
                        voice.name.toLowerCase().includes(targetLanguage)
                    );
                    
                    if (languageVoice) {
                        utterance.voice = languageVoice;
                    }
                    
                    utterance.rate = 0.9;
                    utterance.pitch = 1;
                    utterance.volume = 1;

                    // Update button state
                    this.playBtn.disabled = true;
                    this.playBtn.innerHTML = '<i class="fas fa-spinner fa-spin mr-2"></i>Playing...';

                    // Speak the text
                    utterance.onend = () => {
                        this.playBtn.disabled = false;
                        this.playBtn.innerHTML = '<i class="fas fa-play mr-2"></i>Play Translation';
                    };

                    utterance.onerror = (event) => {
                        this.playBtn.disabled = false;
                        this.playBtn.innerHTML = '<i class="fas fa-play mr-2"></i>Play Translation';
                        this.showError('Speech synthesis error: ' + event.error);
                    };

                    window.speechSynthesis.speak(utterance);

                } catch (error) {
                    this.playBtn.disabled = false;
                    this.playBtn.innerHTML = '<i class="fas fa-play mr-2"></i>Play Translation';
                    this.showError('Failed to play translation: ' + error.message);
                }
            }

            updateSettings() {
                this.playBtn.disabled = !this.voiceEnabled.checked || !this.currentTranslation;
            }

            showError(message) {
                this.originalText.innerHTML = '<span class="text-red-500">Error: ' + message + '</span>';
                this.translatedText.textContent = '';
            }
        }

        // Initialize the app when DOM is loaded
        document.addEventListener('DOMContentLoaded', () => {
            new TranslationApp();
        });
    </script>
</body>
</html>`;

  return new Response(html, {
    headers: {
      'Content-Type': 'text/html',
      'Cache-Control': 'public, max-age=3600'
    }
  });
}

async function handleTranslation(request, env) {
  // Check if request method is POST
  if (request.method !== 'POST') {
    return new Response(JSON.stringify({ 
      error: 'Method not allowed. Use POST method.' 
    }), {
      status: 405,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }

  // Check if request has content
  const contentType = request.headers.get('content-type');
  if (!contentType || !contentType.includes('application/json')) {
    return new Response(JSON.stringify({ 
      error: 'Content-Type must be application/json' 
    }), {
      status: 400,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }

  let body;
  try {
    body = await request.json();
  } catch (error) {
    return new Response(JSON.stringify({ 
      error: 'Invalid JSON in request body' 
    }), {
      status: 400,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }

  const { text, sourceLanguage, targetLanguage } = body;

  // Validate required fields
  if (!text || !sourceLanguage || !targetLanguage) {
    return new Response(JSON.stringify({ 
      error: 'Missing required fields: text, sourceLanguage, targetLanguage' 
    }), {
      status: 400,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }
  
  const messages = [
    {
      role: "system",
      content: 'You are a professional translator. Translate the given text from ' + sourceLanguage + ' to ' + targetLanguage + '. Provide only the translation without explanation.'
    },
    {
      role: "user",
      content: text
    }
  ];

  const response = await env.AI.run("@cf/meta/llama-3-8b-instruct", {
    messages,
    max_tokens: 1000,
    temperature: 0.3
  });

  return new Response(JSON.stringify({ 
    translation: response.response,
    sourceText: text,
    sourceLanguage,
    targetLanguage
  }), {
    headers: { 
      'Content-Type': 'application/json',
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type, Authorization'
    }
  });
}

async function createTranslationSession(env) {
  try {
    if (!env.TRANSLATION_SESSIONS) {
      return new Response(JSON.stringify({ 
        error: 'Translation sessions service not available' 
      }), {
        status: 503,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      });
    }

    const sessionId = crypto.randomUUID();
    const stub = env.TRANSLATION_SESSIONS.get(env.TRANSLATION_SESSIONS.idFromName(sessionId));
    
    await stub.initializeSession(sessionId);
    
    return new Response(JSON.stringify({ 
      sessionId,
      websocketUrl: 'wss://your-domain.workers.dev/websocket?session=' + sessionId,
      message: 'Session created successfully'
    }), {
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  } catch (error) {
    console.error('Session creation error:', error);
    return new Response(JSON.stringify({ 
      error: 'Failed to create session: ' + error.message 
    }), {
      status: 500,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }
}

async function getTranslationSession(request, env) {
  try {
    const url = new URL(request.url);
    const sessionId = url.searchParams.get('session');
    
    if (!sessionId) {
      return new Response(JSON.stringify({ 
        error: 'Session ID required' 
      }), {
        status: 400,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      });
    }

    if (!env.TRANSLATION_SESSIONS) {
      return new Response(JSON.stringify({ 
        error: 'Translation sessions service not available' 
      }), {
        status: 503,
        headers: { 
          'Content-Type': 'application/json',
          'Access-Control-Allow-Origin': '*',
          'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
          'Access-Control-Allow-Headers': 'Content-Type, Authorization'
        }
      });
    }

    const stub = env.TRANSLATION_SESSIONS.get(env.TRANSLATION_SESSIONS.idFromName(sessionId));
    const sessionData = await stub.getSessionData();
    
    return new Response(JSON.stringify(sessionData), {
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  } catch (error) {
    console.error('Session retrieval error:', error);
    return new Response(JSON.stringify({ 
      error: 'Failed to retrieve session: ' + error.message 
    }), {
      status: 500,
      headers: { 
        'Content-Type': 'application/json',
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, POST, PUT, DELETE, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type, Authorization'
      }
    });
  }
}

async function handleWebSocket(request, env) {
  const url = new URL(request.url);
  const sessionId = url.searchParams.get('session');
  
  if (!sessionId) {
    return new Response('Session ID required', { status: 400 });
  }

  const pair = new WebSocketPair();
  const [client, server] = Object.values(pair);
  
  server.accept();
  
  const stub = env.TRANSLATION_SESSIONS.get(env.TRANSLATION_SESSIONS.idFromName(sessionId));
  await stub.handleWebSocketConnection(server);
  
  return new Response(null, {
    status: 101,
    webSocket: client,
  });
}
