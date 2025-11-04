class TranslationApp {
    constructor() {
        this.sessionId = null;
        this.websocket = null;
        this.isRecording = false;
        this.mediaRecorder = null;
        this.audioChunks = [];
        this.currentAudioUrl = null;
        
        this.initializeElements();
        this.bindEvents();
        this.initializeSession();
    }

    initializeElements() {
        // Buttons
        this.voiceBtn = document.getElementById('voiceBtn');
        this.translateBtn = document.getElementById('translateBtn');
        this.playBtn = document.getElementById('playBtn');
        
        // Inputs
        this.sourceLanguage = document.getElementById('sourceLanguage');
        this.targetLanguage = document.getElementById('targetLanguage');
        this.textInput = document.getElementById('textInput');
        this.voiceEnabled = document.getElementById('voiceEnabled');
        
        // Display elements
        this.voiceBtnText = document.getElementById('voiceBtnText');
        this.voiceStatus = document.getElementById('voiceStatus');
        this.originalText = document.getElementById('originalText');
        this.translatedText = document.getElementById('translatedText');
        this.history = document.getElementById('history');
    }

    bindEvents() {
        this.voiceBtn.addEventListener('click', () => this.toggleVoiceRecording());
        this.translateBtn.addEventListener('click', () => this.translateText());
        this.playBtn.addEventListener('click', () => this.playTranslation());
        
        this.sourceLanguage.addEventListener('change', () => this.updateSettings());
        this.targetLanguage.addEventListener('change', () => this.updateSettings());
        this.voiceEnabled.addEventListener('change', () => this.updateSettings());
    }

    async initializeSession() {
        try {
            const response = await fetch('/session', { method: 'POST' });
            const data = await response.json();
            
            this.sessionId = data.sessionId;
            this.connectWebSocket(data.websocketUrl);
            
        } catch (error) {
            console.error('Failed to initialize session:', error);
            this.showError('Failed to initialize translation session');
        }
    }

    connectWebSocket(websocketUrl) {
        this.websocket = new WebSocket(websocketUrl);
        
        this.websocket.onopen = () => {
            console.log('WebSocket connected');
            this.updateStatus('Connected to translation service');
        };
        
        this.websocket.onmessage = (event) => {
            const data = JSON.parse(event.data);
            this.handleWebSocketMessage(data);
        };
        
        this.websocket.onerror = (error) => {
            console.error('WebSocket error:', error);
            this.showError('Connection error');
        };
        
        this.websocket.onclose = () => {
            console.log('WebSocket disconnected');
            this.updateStatus('Disconnected - attempting to reconnect...');
            setTimeout(() => this.connectWebSocket(websocketUrl), 3000);
        };
    }

    handleWebSocketMessage(data) {
        switch (data.type) {
            case 'connected':
                console.log('Session connected:', data.sessionId);
                break;
                
            case 'translation_complete':
                this.displayTranslation(data);
                this.addToHistory(data);
                if (data.audioUrl) {
                    this.currentAudioUrl = data.audioUrl;
                    this.playBtn.disabled = false;
                }
                break;
                
            case 'transcription':
                this.updateStatus(`Transcribed: "${data.text}" (confidence: ${data.confidence})`);
                break;
                
            case 'error':
                this.showError(data.message);
                break;
                
            case 'history':
                this.displayHistory(data.messages);
                break;
        }
    }

    async toggleVoiceRecording() {
        if (this.isRecording) {
            this.stopRecording();
        } else {
            await this.startRecording();
        }
    }

    async startRecording() {
        try {
            const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
            this.mediaRecorder = new MediaRecorder(stream);
            this.audioChunks = [];
            
            this.mediaRecorder.ondataavailable = (event) => {
                this.audioChunks.push(event.data);
            };
            
            this.mediaRecorder.onstop = () => {
                const audioBlob = new Blob(this.audioChunks, { type: 'audio/wav' });
                this.sendAudioToServer(audioBlob);
            };
            
            this.mediaRecorder.start();
            this.isRecording = true;
            this.updateVoiceButton(true);
            this.updateStatus('Recording... Speak now');
            
        } catch (error) {
            console.error('Failed to start recording:', error);
            this.showError('Failed to access microphone');
        }
    }

    stopRecording() {
        if (this.mediaRecorder && this.isRecording) {
            this.mediaRecorder.stop();
            this.mediaRecorder.stream.getTracks().forEach(track => track.stop());
            this.isRecording = false;
            this.updateVoiceButton(false);
            this.updateStatus('Processing audio...');
        }
    }

    async sendAudioToServer(audioBlob) {
        if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
            const reader = new FileReader();
            reader.onload = () => {
                const base64Audio = reader.result.split(',')[1];
                this.websocket.send(JSON.stringify({
                    type: 'audio',
                    audio: base64Audio
                }));
            };
            reader.readAsDataURL(audioBlob);
        }
    }

    async translateText() {
        const text = this.textInput.value.trim();
        if (!text) {
            this.showError('Please enter text to translate');
            return;
        }
        
        if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
            this.websocket.send(JSON.stringify({
                type: 'text',
                text: text
            }));
            
            this.updateStatus('Translating text...');
        }
    }

    updateSettings() {
        if (this.websocket && this.websocket.readyState === WebSocket.OPEN) {
            this.websocket.send(JSON.stringify({
                type: 'settings',
                settings: {
                    sourceLanguage: this.sourceLanguage.value,
                    targetLanguage: this.targetLanguage.value,
                    voiceEnabled: this.voiceEnabled.checked
                }
            }));
        }
    }

    displayTranslation(data) {
        this.originalText.innerHTML = `<strong>Original:</strong> ${data.originalText}`;
        this.translatedText.textContent = data.translatedText;
        this.updateStatus('Translation complete');
    }

    addToHistory(data) {
        const historyItem = document.createElement('div');
        historyItem.className = 'bg-gray-50 rounded-lg p-3';
        historyItem.innerHTML = `
            <div class="flex justify-between items-start mb-1">
                <span class="text-sm text-gray-500">${new Date(data.timestamp).toLocaleTimeString()}</span>
                <span class="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded">
                    ${data.sourceLanguage} → ${data.targetLanguage}
                </span>
            </div>
            <div class="text-sm">
                <div class="text-gray-600 mb-1">"${data.originalText}"</div>
                <div class="font-medium text-gray-900">"${data.translatedText}"</div>
            </div>
        `;
        
        if (this.history.firstChild?.textContent.includes('No translations yet')) {
            this.history.innerHTML = '';
        }
        
        this.history.insertBefore(historyItem, this.history.firstChild);
        
        // Keep only last 20 items in display
        while (this.history.children.length > 20) {
            this.history.removeChild(this.history.lastChild);
        }
    }

    displayHistory(messages) {
        this.history.innerHTML = '';
        messages.reverse().forEach(message => {
            this.addToHistory(message);
        });
    }

    async playTranslation() {
        if (this.currentAudioUrl) {
            try {
                const audio = new Audio(this.currentAudioUrl);
                await audio.play();
            } catch (error) {
                console.error('Failed to play audio:', error);
                this.showError('Failed to play translation audio');
            }
        }
    }

    updateVoiceButton(isRecording) {
        if (isRecording) {
            this.voiceBtn.classList.remove('bg-blue-500', 'hover:bg-blue-600');
            this.voiceBtn.classList.add('bg-red-500', 'hover:bg-red-600');
            this.voiceBtnText.textContent = 'Stop Recording';
        } else {
            this.voiceBtn.classList.remove('bg-red-500', 'hover:bg-red-600');
            this.voiceBtn.classList.add('bg-blue-500', 'hover:bg-blue-600');
            this.voiceBtnText.textContent = 'Start Speaking';
        }
    }

    updateStatus(message) {
        this.voiceStatus.textContent = message;
    }

    showError(message) {
        this.voiceStatus.textContent = `Error: ${message}`;
        this.voiceStatus.classList.add('text-red-600');
        setTimeout(() => {
            this.voiceStatus.classList.remove('text-red-600');
        }, 3000);
    }
}

// Initialize the app when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new TranslationApp();
});
