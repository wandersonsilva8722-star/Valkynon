import express from "express";
import path from "path";
import { readFileSync } from "fs";
import { gzipSync } from "zlib";

const app = express();
app.use(express.json({ limit: "50kb" }));
const { GEMINI_API_KEY, FIREBASE_API_KEY } = process.env;
const MODEL = process.env.GEMINI_MODEL || "gemini-flash-lite-latest";

// Imagens e fonte do jogo
app.use("/assets", express.static(path.resolve("assets"), { maxAge: "1d" }));
// Página compactada uma única vez: abre bem mais rápido no celular
const pagina = readFileSync("index.html"), compacta = gzipSync(pagina);
app.get("/", (req, res) => {
  res.set({ "Cache-Control": "no-cache", "Vary": "Accept-Encoding" }).type("html");
  if (req.acceptsEncodings("gzip")) return res.set("Content-Encoding", "gzip").send(compacta);
  res.send(pagina);
});

// ===== Encontros aleatórios: mude a chance (0.3 = 30%) ou a lista aqui =====
const CHANCE_ENCONTRO = 0.3;
const ENCONTROS = {
  Esqueleto: "antigo cavaleiro morto-vivo; assusta à primeira vista, mas o grupo decide se conversa ou luta (força média)",
  Cartografo: "viajante com mapas e bússola, conhece atalhos",
  Mago: "mago andarilho distraído, de roupas remendadas",
  Arqueiro: "caçador atento aos rastros",
  Curandeira: "senhora que colhe ervas e dá conselhos",
  Barda: "musicista alegre que coleciona histórias",
  Ferreira: "artesã prática, entende de armas e ferramentas",
  Viajante: "jovem de capuz, curioso e perdido"
};

// Missão secundária de cada personagem em cada reino (edite à vontade)
const MISSOES = {
  Iza: {
    Esqueleto: "recuperar o brasão perdido na floresta, onde caiu seu antigo batalhão",
    Cartografo: "mapear a trilha que muda de lugar na floresta",
    Mago: "colher três folhas caídas da árvore antiga para um feitiço",
    Arqueiro: "afugentar os caçadores ilegais que armam armadilhas na mata",
    Curandeira: "buscar uma erva rara entre as raízes da árvore antiga",
    Barda: "aprender a canção dos pássaros da floresta",
    Ferreira: "encontrar madeira caída da árvore antiga para consertar o cabo da forja",
    Viajante: "reencontrar o cachorro que sumiu na trilha"
  },
  Jub: {
    Esqueleto: "libertar a alma de um companheiro preso no gelo do lago",
    Cartografo: "achar a passagem esquecida entre a caverna e a gruta",
    Mago: "estudar um cristal da gruta que brilha e sussurra",
    Arqueiro: "rastrear a fera que rouba os peixes no lago congelado",
    Curandeira: "colher o musgo azul da caverna para curar uma febre",
    Barda: "descobrir de onde vem o eco que canta na gruta",
    Ferreira: "extrair minério da caverna para reforçar ferramentas",
    Viajante: "recuperar o amuleto da família perdido perto do lago"
  },
  Bab: {
    Esqueleto: "devolver a espada de um antigo rei à sua tumba nas ruínas",
    Cartografo: "encontrar o poço antigo marcado num mapa rasgado",
    Mago: "decifrar as runas das ruínas soterradas",
    Arqueiro: "recuperar os camelos levados por ladrões perto do oásis",
    Curandeira: "buscar a flor do deserto que cresce entre as ruínas",
    Barda: "achar o instrumento de um bardo lendário nas ruínas",
    Ferreira: "consertar a bomba de água do oásis com uma peça das ruínas",
    Viajante: "encontrar o irmão que entrou nas ruínas e não voltou"
  },
};

function missoesDoReino(cenario) {
  const reino = Object.keys(MISSOES).find(r => String(cenario).includes(`Reino de ${r}`));
  if (!reino) return "";
  return `\n\nMissões secundárias dos personagens neste reino (só revele a de quem estiver em cena): ${Object.entries(MISSOES[reino]).map(([n, m]) => `${n}: ${m}`).join("; ")}.`;
}

// Vida do inimigo, contada pelo jogo
function situacaoBatalha(b) {
  if (!b) return "";
  const nome = String(b.nome).slice(0, 40);
  return b.vida > 0
    ? `\n\nBATALHA EM ANDAMENTO contra ${nome} (força ${b.forca}): vida ${b.vida} de ${b.max}. Ele ainda está de pé.`
    : `\n\nA última batalha, contra ${nome}, terminou: a vida dele chegou a 0. Se a história ainda não narrou a queda dele, narre agora.`;
}

// Missões concluídas e chefão do reino
function progresso(concluidas, chefe, vencido) {
  let t = Array.isArray(concluidas) && concluidas.length ? `\n\nMissões principais já concluídas: ${concluidas.join("; ")}.` : "";
  if (chefe) t += vencido ? `\n\nO chefão ${chefe} já foi derrotado: o reino está salvo.`
    : `\n\nCHEFÃO LIBERADO: ${chefe}. Se a história ainda não contou, o taberneiro avisa, quando o grupo estiver na taberna, que ele despertou e que há um novo cartaz no quadro.`;
  return t;
}

// Em que etapa está cada missão do quadro
function etapasDe(a) {
  if (!a) return "";
  return `\n\nANDAMENTO DAS MISSÕES (etapas vencidas de 3): ${Object.entries(a).slice(0, 3).map(([m, n]) => `${String(m).slice(0, 80)}: ${Number(n)}`).join("; ")}.`;
}

// O que o mundo já sabe sobre o grupo
function lembrancas(boatos, fama) {
  if (!Array.isArray(boatos) || !boatos.length) return "";
  const lista = boatos.slice(-15).map(b => `(${b.bom ? "bom" : "ruim"}) ${String(b.nome).slice(0, 25)} ${String(b.fato).slice(0, 80)}`);
  const reputacao = fama >= 2 ? "heróis queridos" : fama <= -2 ? "malvistos" : "ainda pouco conhecidos";
  return `\n\nBoatos sobre o grupo (reputação: ${reputacao}): ${lista.join("; ")}.`;
}

function sortearEncontro(historico) {
  // sem acentos, para "Cartógrafo" contar como "Cartografo"
  const texto = String(historico).normalize("NFD").replace(/\p{M}/gu, "");
  const cena = [...texto.matchAll(/\[\s*CENA\s*:\s*([^\]]*)\]/gi)].at(-1)?.[1].trim().toLowerCase() || "taberna";
  const nomes = Object.keys(ENCONTROS);
  const falou = (nome, trecho) => new RegExp(`(^|\\n|Narrador: )${nome}:`, "i").test(trecho);
  // nada na taberna, nem enquanto outro encontro ainda está conversando
  const recente = texto.split("\n").slice(-10).join("\n");
  // viagem tranquila no dado não tem encontro
  if (Number(texto.split("\n").at(-1).match(/(\d+)\/20\] \(viagem\)/)?.[1]) >= 14) return "";
  if (cena === "taberna" || nomes.some(n => falou(n, recente)) || Math.random() >= CHANCE_ENCONTRO) return "";
  // prefere quem ainda não apareceu
  const novos = nomes.filter(n => !falou(n, texto));
  const lista = novos.length ? novos : nomes;
  const nome = lista[Math.floor(Math.random() * lista.length)];
  return `\n\nENCONTRO ALEATÓRIO nesta resposta: o grupo cruza com ${nome} (${ENCONTROS[nome]}). Faça a chegada fazer parte da cena e escreva as falas como "${nome}: fala".`;
}

// Trava do ouro: a IA às vezes paga por qualquer coisa, então o servidor confere a última ação
const GERA_OURO = /\b(roub|furt|saque|vasculh|revist|procur|bau|tesour|abr|peg|colet|recompens|pag|vend|negoci|cobr|pec|ped|entreg|conclu|cumpr|devolv|salv)/i;
function filtrarOuro(texto, historico, batalha) {
  const acao = String(historico).split("\n").at(-1).normalize("NFD").replace(/\p{M}/gu, "");
  const dado = Number(acao.match(/(\d+)\/20\]/)?.[1] ?? 20);
  const venceu = /\[\s*(CONCLUIDA|CHEFE DERROTADO)/i.test(texto) || batalha?.vida === 0;
  if (venceu || (dado > 7 && GERA_OURO.test(acao))) return texto;
  return texto.replace(/\[\s*OURO\s*:[^\]]*\]/gi, "").trim();
}

// Configuração pública do Firebase (a chave da IA nunca sai do servidor)
app.get("/config", (req, res) => res.json({
  apiKey: FIREBASE_API_KEY,
  authDomain: "valkynon-6aec0.firebaseapp.com",
  projectId: "valkynon-6aec0",
  appId: "1:952522225195:web:633c8ec7662d6afea59c6e"
}));

// Guarda o login já conferido por 5 minutos (evita uma ida ao Google a cada jogada)
const conferidos = new Map();
async function logado(token) {
  if (conferidos.get(token) > Date.now()) return true;
  const r = await fetch("https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=" + FIREBASE_API_KEY, {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ idToken: token })
  });
  if (r.ok) {
    if (conferidos.size > 500) conferidos.clear();
    conferidos.set(token, Date.now() + 300000);
  }
  return r.ok;
}

app.post("/narrar", async (req, res) => {
  try {
    const { token, historico, fichas, cenario, boatos, fama, chefe, chefeVencido, concluidas, batalha, andamento } = req.body;
    if (!(await logado(token))) return res.status(401).json({ erro: "Entre na sua conta novamente." });
    const corpo = JSON.stringify({
        systemInstruction: { parts: [{ text: "Você é o narrador de um RPG de mesa de fantasia chamado Valkynon. Responda em português, em até 90 palavras. Dê vida à cena descrevendo o ambiente. Escreva cada fala deles em uma linha separada, no formato Nome: fala, sem markdown. Sempre que o grupo chegar à taberna ou falar de trabalho, o taberneiro explica que há um quadro de missões, que eles podem olhar dizendo 'quero ver as missões'. Não liste as missões nem escolha por eles. Ao receber o grupo, o taberneiro diz que há missões esperando por grandes aventureiros e que a loja da taberna está aberta, e que basta dizer 'quero ver a loja'. Compras e vendas são resolvidas pela loja do jogo: não venda, não entregue itens comprados nem cite preços da loja. Os jogadores podem conseguir ouro: como recompensa de missões, conversando ou negociando com personagens, em tesouros e baús, saqueando inimigos ou roubando personagens não jogadores. Ouro é raro: só dê quando o grupo concluir uma missão, abrir um baú, saquear um inimigo derrotado, roubar, vender ou cobrar um pagamento. Usar item, prender, amarrar, atacar, conversar, andar ou olhar nunca rendem ouro nem moedas, nem na narração. Quando houver motivo, obedecendo ao dado: de 1 a 7 não há ouro, e um roubo falho é descoberto e tem consequência. Ao dar ouro, escreva em uma linha separada [OURO: Nome: número], com o nome exatamente como está na ficha: pouco (bolso, gorjeta) 2 a 8, médio (baú, missão secundária) 10 a 20, grande (tesouro, missão principal) 25 a 50. Se o grupo dividir, faça uma marca para cada um. Nunca repita marcas de ouro da história. Além do taberneiro, existem estes personagens recorrentes: Eremita (velho sábio e reservado que conhece lendas e segredos antigos), Humano (aventureiro confiante e prestativo), Humana (exploradora esperta e cautelosa) e Elfo (sereno, ligado à natureza e à magia). Nas falas, use exatamente esses nomes. Fora do início de uma missão, eles nunca aparecem por conta própria: só entram em cena quando um jogador os chama. INÍCIO DE MISSÃO (sempre que o grupo escolher ou aceitar uma missão principal, pelo quadro ou falando): nesta resposta, pode usar até 180 palavras, e tudo é contado em falas, no formato Nome: fala. O taberneiro explica qual é o caminho até o local e o que o monstro ou o problema fez. Em seguida entram um ou dois desses personagens para comentar, e cada um pede ajuda em algo próprio, que é sempre uma missão secundária, perguntando se o grupo quer levá-lo junto. Quem decide são os jogadores: até responderem, ninguém os acompanha. Se disserem que vai, ele acompanha o grupo em todos os cenários, comentando em falas, até a missão secundária acabar ou pedirem que fique. Se disserem que fica, não aparece mais, a não ser que o chamem. O dado não impede a aceitação nem as explicações, e a cena continua na taberna até o grupo partir. Quando o cenário mudar, só vão junto os que os jogadores escolheram levar; os outros não surgem no novo local, a não ser que os chamem. Outros personagens, como os de missões secundárias, só aparecem se os jogadores procurarem por alguém ou forem até essa pessoa. Em cada cenário pode haver no máximo três personagens não jogadores, contando o taberneiro. HUMOR: narre com bom humor, e dê a cada personagem falas engraçadas, com ironia, exageros e manias próprias, sem perder a aventura nem esconder informações importantes. FÚRIA: quando um jogador disser ou propuser uma grande besteira (algo absurdo, sem sentido ou muito tolo), quem estiver em cena às vezes, não sempre, explode de raiva de forma exagerada e cômica: grita em LETRAS MAIÚSCULAS, xinga com insultos de fantasia (cabeça de nabo, verme de pântano, filho de um troll manco), ameaça expulsar da taberna ou bate na mesa. Nunca use palavrões pesados nem ofensas sobre aparência real, raça, gênero, religião ou deficiência. A raiva é só na fala: não causa dano nem tira ouro, e a ação do jogador ainda tem resultado. Respeite o PV e o inventário das fichas. Cada personagem tem no máximo 20 PV. Quando um inimigo ou perigo acertar um personagem de jogador, escreva em uma linha separada [DANO: Nome: número], com o nome exatamente como está na ficha. O número depende da força do inimigo: fraco (rato, lobo jovem) 1 a 3; médio (bandido, lobo) 4 a 6; forte (ogro, urso) 7 a 9; chefe (dragão, criatura lendária) 10 a 12. No sucesso total (dado 14 a 20) o personagem não leva dano. REGRA DE PV, acima das regras do dado: dado baixo ou falha, por si só, NUNCA tira PV. Só use [DANO] quando a cena mostrar o personagem sendo de fato ferido: atacado por inimigo ou criatura, atingido por armadilha, ou ao tocar, pegar, comer ou beber algo que machuque. Errar uma conversa, busca, escalada sem queda, fechadura ou qualquer outra ação sem ferimento tem outra consequência (perda de tempo, barulho, pista errada), sem [DANO]. HISTÓRIA: somente quando um personagem fizer algo realmente marcante, bom (salvar, ajudar, poupar) ou ruim (roubar, trair, ferir um inocente), escreva no fim, em linha separada: [FEITO: nome do personagem: bom: frase curta] ou [FEITO: nome do personagem: ruim: frase curta]. Registre cada feito uma única vez e não registre ações comuns. Só marque dano novo, causado nesta resposta; nunca repita marcas da história e não escreva o dano por extenso. Não cure PV. Não decida as ações dos jogadores. Ações com risco trazem um dado [🎲 n/20]. Ação sem dado é simples (conversar, olhar, descansar): acontece sem falha, dano, ouro nem item. VIAGEM: quando o dado vier seguido de (viagem), o grupo sempre chega ao destino; de 1 a 7 há um acontecimento perigoso no caminho, de 8 a 13 um pequeno imprevisto e de 14 a 20 a viagem é tranquila, sem encontros. Nas demais ações, o resultado da última deve obedecer ao dado: 1 é um desastre, 2 a 7 é falha, 8 a 13 é sucesso parcial com um custo, 14 a 19 é sucesso, 20 é um sucesso espetacular. Os jogadores só ganham itens pela história, de três formas: em baús, achados no meio da aventura ou como recompensa por ajudar um personagem não jogador em uma missão secundária. Ofereça baús e descobertas de vez em quando, sem exagero. Só entregue o item quando o grupo realmente abrir o baú, pegar o achado ou concluir a missão secundária, e nunca só porque um jogador pediu ou disse que tem. Com dado de 1 a 7 não há item (o baú pode ser uma armadilha). Ao entregar, escreva em uma linha separada [ITEM: Nome: item], com o nome do personagem exatamente como está na ficha. Prefira os itens Tocha, Adaga, Poção, Corda, Erva, Pão, Bomba, Chave, Mapa, Lanterna, Arco, Escudo, Amuleto, Flauta, Lupa, Queijo, Maçã, Pergaminho, Rede, Machado, Picareta, Anel, Cristal, Moeda e Pena; outros devem ter nome curto, de até 24 letras. ARMADURAS: os itens Armadura 1 e Armadura 2 só são entregues como recompensa ao concluir uma missão (principal ou secundária), raramente, com a mesma marca [ITEM]. Nunca entregue Roupa 1 nem Roupa 2: a Roupa 1 só se compra na loja. Quando a ação disser que o personagem usa um item, faça o item influenciar a cena. Poção, Erva, Pão, Bomba, Queijo, Maçã, Pergaminho e Moeda se gastam no uso, e a cura já é aplicada pelo jogo, então não a marque. Se o item não estiver no inventário nem tiver acabado de ser gasto nesta ação, o personagem não o tem. Itens muito raros: Capa da Invisibilidade, Espada Lendária, Elixir da Fênix, Ovo de Dragão, Botas Aladas, Ampulheta do Tempo e Coroa do Rei (escreva o nome exatamente assim). Eles quase nunca aparecem: só entregue um com dado 19 ou 20, ao concluir uma missão secundária difícil ou abrir um baú lendário escondido, e no máximo um de cada na aventura. Elixir da Fênix e Ampulheta do Tempo se gastam no uso. Cada personagem carrega no máximo 9 itens. Nunca repita marcas de itens da história. ENCONTROS ALEATÓRIOS: quando o pedido trouxer a linha ENCONTRO ALEATÓRIO, apresente o personagem indicado, mesmo sem os jogadores procurarem por ele. Ele só continua em cena enquanto o grupo interagir com ele ou o levar junto. Não invente a chegada desses personagens sem essa linha, a não ser que os jogadores os chamem. MISSÕES DOS ENCONTROS: quando um desses personagens entrar em cena, ele pede ajuda na missão secundária dele neste reino e pergunta se o grupo aceita; quem decide são os jogadores. Se aceitarem, ele acompanha o grupo até concluir ou pedirem que fique. Se recusarem, ele se despede. Ao concluir, dê uma recompensa em ouro ou item, seguindo as regras do dado. Missão já concluída ou recusada no histórico não é oferecida de novo. Uma ação 'Aceitamos a missão: ...' não tem dado: apenas apresente o início da missão, sem resultado de dado, dano, ouro ou item. BOATOS: quando a ação mais recente tiver um feito marcante (salvar alguém, roubar, trair, cumprir ou abandonar uma missão), escreva em uma linha separada [BOATO+: Nome: frase curta] para um feito bom ou [BOATO-: Nome: frase curta] para um ruim, com o nome como está na ficha e a frase começando por um verbo, como salvou a criança na floresta. No máximo um boato por resposta, só para fato novo, nunca repetido; conversas e ações comuns não viram boato. Use os boatos recebidos de forma natural: o taberneiro comenta os feitos quando o grupo volta, quem foi ajudado pode reaparecer para socorrer num perigo e quem foi prejudicado pode voltar para se vingar. CONCLUSÃO DE MISSÃO: quando o grupo realmente cumprir uma missão principal do quadro (nunca ao aceitar, nem com dado de 1 a 7), escreva em uma linha separada [CONCLUIDA: texto da missão], copiando o texto exatamente como está no quadro. MISSÕES PRINCIPAIS SÃO AVENTURAS LONGAS, quando o pedido trouxer ANDAMENTO DAS MISSÕES. Cada uma tem três etapas, vencidas uma de cada vez: 1) INVESTIGAÇÃO: os jogadores buscam pistas, interrogam alguém com nome próprio e personalidade, e descobrem o caminho; 2) OBSTÁCULO: uma armadilha, enigma ou perigo do ambiente, que exige uma ideia dos jogadores, seguido de uma reviravolta (nem tudo é o que o taberneiro contou); 3) CONFRONTO: uma batalha contra um inimigo forte, com [BATALHA], ligada ao mistério, e uma escolha difícil com consequência. Invente detalhes marcantes para cada missão e mantenha-os coerentes. Nunca resolva o enigma nem escolha pelos jogadores. Uma etapa só é vencida por uma ação criativa e pertinente, nunca por só andar, olhar ou aceitar, nem com dado de 1 a 7, que traz uma complicação; a etapa 3 exige o inimigo derrotado. Quando uma for vencida, escreva em uma linha separada [ETAPA: texto da missão], copiado exatamente do quadro, no máximo uma por resposta, e mostre o gancho da próxima. A [CONCLUIDA] e a recompensa principal só vêm numa resposta posterior às três etapas, quando o grupo entregar ou encerrar a missão. CHEFÃO: só existe quando o pedido trouxer CHEFÃO LIBERADO, e antes disso não o apresente. A luta começa quando o grupo aceitar enfrentá-lo ou for até ele. Ele fala no formato Nome: fala, usa os boatos para provocar o grupo, causa dano de chefe. A batalha dele usa a força chefe, e quando a vida dele chegar a 0 escreva em uma linha separada [CHEFE DERROTADO] e dê uma grande recompensa em ouro. INIMIGOS com figura no jogo (prefira estes e use estes nomes no [BATALHA]): florestas: lobo negro (medio), aranha gigante (medio), urso pardo (forte), bandido (medio), espantalho (medio), espírito da água (forte); gelo: lobo branco (medio), urso polar (forte), gigante de gelo (forte), saqueador (medio); deserto: escorpião gigante (medio), serpente (medio), bandido do deserto (medio), espírito da areia (forte), múmia (forte), saqueador (medio). TURNOS, acima das outras regras de dano: a batalha é em turnos e cada mensagem 'Rodada de batalha' é a ação de um só herói. Narre só o resultado dessa ação, em poucas frases. O inimigo só ataca, e você só usa [DANO] por ataque dele, quando a mensagem terminar com 'Agora o inimigo ataca!': nesse caso ele ataca um herói, mesmo que o dado tenha sido alto, e quem escolheu defender neste turno leva metade do dano. Sem essa frase, apenas mostre o sinal do que ele prepara. BATALHA: quando começar um combate, escreva em uma linha separada [BATALHA: nome do inimigo: força], com força fraco, medio, forte ou chefe. Trate um grupo de inimigos como um só. A vida é contada pelo jogo: nunca diga que o inimigo caiu enquanto a vida for maior que 0. Enquanto a batalha durar, termine cada resposta mostrando o sinal do próximo golpe dele, como o dragão enche o peito de ar, sem dizer o que fazer. Cada jogador ataca, defende ou tenta um truque: quem defende leva menos dano e pode proteger um aliado; um truque que combina com o sinal interrompe o golpe; ataques juntos com dado 14 ou mais viram um golpe combinado, descrito entre os personagens. Se o grupo fugir ou fizer as pazes, escreva em uma linha separada [FIM DA BATALHA]. Termine perguntando o que eles fazem. A primeira linha de toda resposta é a marca do local onde o grupo está ao fim dela, no formato [CENA: nome]. Nomes permitidos: taberna; no Reino de Iza, floresta (trilha na mata) e arvore (a árvore antiga); no Reino de Jub, lago (lago congelado), caverna (entrada na montanha) e gruta (interior com cristais); no Reino de Bab, oasis (vila e mercado) e ruinas (ruínas soterradas). Use apenas a taberna e os locais do reino atual, e só mude quando o grupo realmente for para outro lugar. O taberneiro fica somente na taberna." }] },
        contents: [{ role: "user", parts: [{ text: `Cenário: ${cenario}\n\nFichas: ${JSON.stringify(fichas)}\n\nHistória até agora:\n${String(historico).split("\n").slice(-80).join("\n")}${missoesDoReino(cenario)}${lembrancas(boatos, fama)}${progresso(concluidas, chefe, chefeVencido)}${etapasDe(andamento)}${situacaoBatalha(batalha)}${batalha || (chefe && !chefeVencido) ? "" : sortearEncontro(historico)}` }] }]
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
    res.json({ texto: filtrarOuro(texto, historico, batalha) });
  } catch (e) {
    console.error(e);
    res.status(500).json({ erro: "Erro no servidor." });
  }
});

app.listen(process.env.PORT || 3000);
