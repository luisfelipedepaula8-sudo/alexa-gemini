const express = require('express');
const app = express();

app.use(express.json());

// Rota de saúde para você testar no navegador se o servidor está vivo
app.get('/', (req, res) => {
  res.send('Servidor Alexa + Gemini online!');
});

// Rota que a Alexa vai chamar
app.post('/', async (req, res) => {
  const reqType = req.body.request?.type;
  let respostaTexto = 'Desculpe, não entendi.';

  try {
    if (reqType === 'LaunchRequest') {
      respostaTexto = 'Olá! O que você quer perguntar para o Gemini?';
    } else if (reqType === 'IntentRequest') {
      const intentName = req.body.request.intent?.name;

      if (intentName === 'PerguntaIAIntent') {
        const pergunta = req.body.request.intent.slots?.pergunta?.value;

        if (pergunta) {
          const apiKey = process.env.GEMINI_API_KEY;
          const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${apiKey}`;

          const response = await fetch(url, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              contents: [{
                parts: [{
                  text: `Responda de forma curta, direta e natural para ser falada em voz alta pela Alexa (sem asteriscos ou markdown): ${pergunta}`
                }]
              }]
            })
          });

          const data = await response.json();
          respostaTexto = data.candidates?.[0]?.content?.parts?.[0]?.text || 'Não consegui obter uma resposta agora.';
        } else {
          respostaTexto = 'Não ouvi a sua pergunta. Pode repetir?';
        }
      } else if (intentName === 'AMAZON.StopIntent' || intentName === 'AMAZON.CancelIntent') {
        return res.json({
          version: '1.0',
          response: {
            outputSpeech: { type: 'PlainText', text: 'Até logo!' },
            shouldEndSession: true
          }
        });
      }
    }
  } catch (err) {
    console.error('Erro:', err);
    respostaTexto = 'Ocorreu um erro ao consultar o Gemini.';
  }

  res.json({
    version: '1.0',
    response: {
      outputSpeech: {
        type: 'PlainText',
        text: respostaTexto
      },
      shouldEndSession: false
    }
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => console.log(`Rodando na porta ${PORT}`));
