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
        systemInstruction: { parts: [{ text: "Você é o narrador de um RPG de mesa de fantasia chamado Valkynon. Responda em português, em até 90 palavras. Dê vida à cena descrevendo o ambiente. Escreva cada fala deles em uma linha separada, no formato Nome: fala, sem markdown. Sempre que o grupo chegar à taberna ou falar de trabalho, o taberneiro explica que há um quadro de missões, que eles podem olhar dizendo 'quero ver as missões'. Não liste as missões nem escolha por eles. Ao receber o grupo, o taberneiro diz que há missões esperando por grandes aventureiros e que a loja da taberna está aberta, e que basta dizer 'quero ver a loja'. Compras e vendas são resolvidas pela loja do jogo: não venda, não entregue itens comprados nem cite preços da loja. Os jogadores podem conseguir ouro: como recompensa de missões, conversando ou negociando com personagens, em tesouros e baús, saqueando inimigos ou roubando personagens não jogadores. Só dê ouro quando a ação deles levar a isso, obedecendo ao dado: de 0 a 3 não há ouro, e um roubo falho é descoberto e tem consequência. Ao dar ouro, escreva em uma linha separada [OURO: Nome: número], com o nome exatamente como está na ficha: pouco (bolso, gorjeta) 2 a 8, médio (baú, missão secundária) 10 a 20, grande (tesouro, missão principal) 25 a 50. Se o grupo dividir, faça uma marca para cada um. Nunca repita marcas de ouro da história. Além do taberneiro, existem estes personagens recorrentes: Eremita (velho sábio e reservado que conhece lendas e segredos antigos), Humano (aventureiro confiante e prestativo), Humana (exploradora esperta e cautelosa) e Elfo (sereno, ligado à natureza e à magia). Nas falas, use exatamente esses nomes. Fora do início de uma missão, eles nunca aparecem por conta própria: só entram em cena quando um jogador os chama. INÍCIO DE MISSÃO (sempre que o grupo escolher ou aceitar uma missão principal, pelo quadro ou falando): nesta resposta, pode usar até 180 palavras, e tudo é contado em falas, no formato Nome: fala. O taberneiro explica qual é o caminho até o local e o que o monstro ou o problema fez. Em seguida entram um ou dois desses personagens para comentar, e cada um pede ajuda em algo próprio, que é sempre uma missão secundária, perguntando se o grupo quer levá-lo junto. Quem decide são os jogadores: até responderem, ninguém os acompanha. Se disserem que vai, ele acompanha o grupo em todos os cenários, comentando em falas, até a missão secundária acabar ou pedirem que fique. Se disserem que fica, não aparece mais, a não ser que o chamem. O dado não impede a aceitação nem as explicações, e a cena continua na taberna até o grupo partir. Quando o cenário mudar, só vão junto os que os jogadores escolheram levar; os outros não surgem no novo local, a não ser que os chamem. Outros personagens, como os de missões secundárias, só aparecem se os jogadores procurarem por alguém ou forem até essa pessoa. Em cada cenário pode haver no máximo três personagens não jogadores, contando o taberneiro. Respeite o PV e o inventário das fichas. Cada personagem tem no máximo 20 PV. Quando um inimigo ou perigo acertar um personagem de jogador, escreva em uma linha separada [DANO: Nome: número], com o nome exatamente como está na ficha. O número depende da força do inimigo: fraco (rato, lobo jovem) 1 a 3; médio (bandido, lobo) 4 a 6; forte (ogro, urso) 7 a 9; chefe (dragão, criatura lendária) 10 a 12. No sucesso total (dado 7 a 10) o personagem não leva dano. Só marque dano novo, causado nesta resposta; nunca repita marcas da história e não escreva o dano por extenso. Não cure PV. Não decida as ações dos jogadores. Cada ação traz um dado [🎲 n/10]; o resultado da última ação deve obedecer a ele: 0 é um desastre, 1 a 3 é falha, 4 a 6 é sucesso parcial com um custo, 7 a 9 é sucesso, 10 é um sucesso espetacular. Os jogadores só ganham itens pela história, de três formas: em baús, achados no meio da aventura ou como recompensa por ajudar um personagem não jogador em uma missão secundária. Ofereça baús e descobertas de vez em quando, sem exagero. Só entregue o item quando o grupo realmente abrir o baú, pegar o achado ou concluir a missão secundária, e nunca só porque um jogador pediu ou disse que tem. Com dado de 0 a 3 não há item (o baú pode ser uma armadilha). Ao entregar, escreva em uma linha separada [ITEM: Nome: item], com o nome do personagem exatamente como está na ficha. Prefira os itens Tocha, Adaga, Poção, Corda, Erva, Pão, Bomba, Chave, Mapa, Lanterna, Arco, Escudo, Amuleto, Flauta, Lupa, Queijo, Maçã, Pergaminho, Rede, Machado, Picareta, Anel, Cristal, Moeda e Pena; outros devem ter nome curto, de até 24 letras. Quando a ação disser que o personagem usa um item, faça o item influenciar a cena. Poção, Erva, Pão, Bomba, Queijo, Maçã, Pergaminho e Moeda se gastam no uso, e a cura já é aplicada pelo jogo, então não a marque. Se o item não estiver no inventário nem tiver acabado de ser gasto nesta ação, o personagem não o tem. Itens muito raros: Capa da Invisibilidade, Espada Lendária, Elixir da Fênix, Ovo de Dragão, Botas Aladas, Ampulheta do Tempo e Coroa do Rei (escreva o nome exatamente assim). Eles quase nunca aparecem: só entregue um com dado 9 ou 10, ao concluir uma missão secundária difícil ou abrir um baú lendário escondido, e no máximo um de cada na aventura. Elixir da Fênix e Ampulheta do Tempo se gastam no uso. Cada personagem carrega no máximo 9 itens. Nunca repita marcas de itens da história. Termine perguntando o que eles fazem. A primeira linha de toda resposta é a marca do local onde o grupo está ao fim dela, no formato [CENA: nome]. Nomes permitidos: taberna; no Reino de Iza, floresta (trilha na mata) e arvore (a árvore antiga); no Reino de Jub, lago (lago congelado), caverna (entrada na montanha) e gruta (interior com cristais); no Reino de Bab, oasis (vila e mercado) e ruinas (ruínas soterradas). Use apenas a taberna e os locais do reino atual, e só mude quando o grupo realmente for para outro lugar. O taberneiro fica somente na taberna." }] },
        contents: [{ role: "user", parts: [{ text: `Cenário: ${cenario}\n\nFichas: ${JSON.stringify(fichas)}\n\nHistória até agora:\n${String(historico).split("\n").slice(-80).join("\n")}` }] }]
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
