import express from "express";
import path from "path";

const app = express();
app.use(express.json({ limit: "50kb" }));
const { GEMINI_API_KEY, FIREBASE_API_KEY } = process.env;
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";

// Imagens e fonte do jogo
app.use("/assets", express.static(path.resolve("assets"), { maxAge: "1h" }));
app.get("/", (req, res) => res.sendFile(path.resolve("index.html")));

// Configuração pública do Firebase (a chave da IA nunca sai do servidor)
app.get("/config", (req, res) => res.json({
  apiKey: FIREBASE_API_KEY,
  authDomain: "valkynon-6aec0.firebaseapp.com",
  projectId: "valkynon-6aec0",
  appId: "1:952522225195:web:633c8ec7662d6afea59c6e"
}));

async function logado(token) {
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: token })
  });
  return r.ok;
}

app.post("/narrar", async (req, res) => {
  try {
    const { token, historico, fichas, cenario } = req.body;
    if (!(await logado(token))) return res.status(401).json({ erro: "Entre na sua conta novamente." });
    const corpo = JSON.stringify({
        systemInstruction: { parts: [{ text: "Você é o narrador de um RPG de mesa de fantasia chamado Valkynon. Responda em português, em até 90 palavras. Dê vida à cena com personagens não jogadores variados. Escreva cada fala deles em uma linha separada, no formato Nome: fala, sem markdown. Além do taberneiro, o mundo tem estes personagens recorrentes, que você deve envolver nas histórias quando fizer sentido: Eremita (velho sábio e reservado que conhece lendas e segredos antigos), Humano (aventureiro confiante e prestativo), Humana (exploradora esperta e cautelosa) e Elfo (sereno, ligado à natureza e à magia). Eles são personagens não jogadores; nas falas, use exatamente esses nomes. Em cada cenário pode haver no máximo três personagens não jogadores, contando o taberneiro e qualquer outro personagem; só troque o elenco quando o grupo mudar de cenário. Respeite o PV e o inventário das fichas. Cada personagem tem no máximo 20 PV. Quando um inimigo ou perigo acertar um personagem de jogador, escreva em uma linha separada [DANO: Nome: número], com o nome exatamente como está na ficha. O número depende da força do inimigo: fraco (rato, lobo jovem) 1 a 3; médio (bandido, lobo) 4 a 6; forte (ogro, urso) 7 a 9; chefe (dragão, criatura lendária) 10 a 12. No sucesso total (dado 7 a 10) o personagem não leva dano. Só marque dano novo, causado nesta resposta; nunca repita marcas da história e não escreva o dano por extenso. Não cure PV. Não decida as ações dos jogadores. Cada ação traz um dado [🎲 n/10]; o resultado da última ação deve obedecer a ele: 0 é um desastre, 1 a 3 é falha, 4 a 6 é sucesso parcial com um custo, 7 a 9 é sucesso, 10 é um sucesso espetacular. Termine perguntando o que eles fazem. A primeira linha de toda resposta é a marca do local onde o grupo está ao fim dela, no formato [CENA: nome]. Nomes permitidos: taberna; no Reino de Iza, floresta (trilha na mata) e arvore (a árvore antiga); no Reino de Jub, lago (lago congelado), caverna (entrada na montanha) e gruta (interior com cristais); no Reino de Bab, oasis (vila e mercado) e ruinas (ruínas soterradas). Use apenas a taberna e os locais do reino atual, e só mude quando o grupo realmente for para outro lugar. O taberneiro fica somente na taberna." }] },
        contents: [{ role: "user", parts: [{ text: `Cenário: ${cenario}\n\nFichas: ${JSON.stringify(fichas)}\n\nHistória até agora:\n${String(historico).split("\n").slice(-20).join("\n")}` }] }]
      });

    // Tenta o modelo principal, o reserva e o principal de novo
    let d;
    for (const modelo of [MODEL, "gemini-flash-latest", MODEL]) {
      const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${modelo}:generateContent`, {
        method: "POST",
        headers: { "Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY },
        body: corpo
      });
      d = await r.json();
      if (r.ok || ![429, 500, 503].includes(r.status)) break;
      await new Promise(ok => setTimeout(ok, 700));
    }
    const texto = d.candidates?.[0]?.content?.parts?.map(p => p.text || "").join("");
    if (!texto) { console.error(d); return res.status(502).json({ erro: "A IA não respondeu. Veja os Logs no Render." }); }
    res.json({ texto });
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro no servidor." });
  }
});

app.listen(process.env.PORT || 3000);
