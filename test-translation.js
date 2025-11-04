// Simple test script to verify the translation API works
async function testTranslation() {
  try {
    console.log('Testing translation API...');
    
    // Test the translation endpoint
    const response = await fetch('http://localhost:8787/translate', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        text: 'Hello, how are you?',
        sourceLanguage: 'en',
        targetLanguage: 'es'
      })
    });

    if (response.ok) {
      const data = await response.json();
      console.log('Translation successful:', data);
      console.log('Original:', data.sourceText);
      console.log('Translated:', data.translation);
    } else {
      const error = await response.json();
      console.log('Translation failed:', error);
    }
  } catch (error) {
    console.error('Test failed:', error.message);
  }
}

// Test health endpoint
async function testHealth() {
  try {
    console.log('Testing health endpoint...');
    const response = await fetch('http://localhost:8787/health');
    
    if (response.ok) {
      const data = await response.json();
      console.log('Health check passed:', data);
    } else {
      console.log('Health check failed');
    }
  } catch (error) {
    console.error('Health test failed:', error.message);
  }
}

// Run tests
console.log('🧪 Running API tests...');
testHealth();
testTranslation();
