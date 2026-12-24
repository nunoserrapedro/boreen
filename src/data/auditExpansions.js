import { normalizePt } from '../engine/matcher.js';

/**
 * Comprehensive Portuguese trivia audit expansions across Journeys #001–#015.
 * Adds missing obvious & rare answers, popular aliases (e.g. Eurovision song titles),
 * and corrects factual edge cases (e.g. Francisco Lázaro as near-miss on Olympic medalists).
 */
const EXPANSIONS = {
  // === #001: A Primeira Jornada ===
  '001:0': {
    // Supermercados
    add: [
      { name: 'SuperCor', aliases: ['supercor el corte ingles'], km: 55 },
      { name: 'Alisuper', km: 75 },
      { name: 'Pão de Açúcar', aliases: ['pao de acucar'], km: 75 },
      { name: 'Continente Bom Dia', aliases: ['bom dia'], km: 25 },
      { name: 'Go Natural', km: 75 },
      { name: 'A Padaria Portuguesa', km: 75 },
      { name: 'Lidl', aliases: ['lidl portugal'], km: 10 },
      { name: 'Auchan', aliases: ['jumbo', 'auchan portugal'], km: 10 },
      { name: 'Dia', aliases: ['dia minipreco'], km: 40 },
      { name: 'Ecomarché', aliases: ['ecomarche'], km: 100 },
    ],
  },
  '001:2': {
    // Eurovisão — adicionar títulos das canções como aliases + artistas em falta
    add: [
      { name: 'Salvador Sobral', aliases: ['amar pelos dois'], km: 10 },
      { name: 'Maro', aliases: ['saudade saudade'], km: 10 },
      { name: 'Mimicat', aliases: ['ai coracao'], km: 10 },
      { name: 'Iolanda', aliases: ['grito'], km: 10 },
      { name: 'The Black Mamba', aliases: ['love is on my side'], km: 25 },
      { name: 'Conan Osíris', aliases: ['telemoveis', 'conan osiris'], km: 25 },
      { name: 'Simone de Oliveira', aliases: ['desfolhada', 'desfolhada portuguesa'], km: 25 },
      { name: 'Paulo de Carvalho', aliases: ['e depois do adeus'], km: 25 },
      { name: 'Doce', aliases: ['bem bom'], km: 25 },
      { name: 'Lúcia Moniz', aliases: ['o meu coracao nao tem cor', 'lucia moniz'], km: 25 },
      { name: 'Dulce Pontes', aliases: ['lusitana paixao'], km: 25 },
      { name: 'Cláudia Pascoal', aliases: ['o jardim', 'claudia pascoal'], km: 40 },
      { name: 'Suzy', aliases: ['quero ser tua'], km: 40 },
      { name: 'Homens da Luta', aliases: ['a luta e alegria'], km: 40 },
      { name: 'Flor-de-Lis', aliases: ['todas as ruas do amor'], km: 40 },
      { name: 'Vânia Fernandes', aliases: ['senhora do mar', 'vania fernandes'], km: 40 },
      { name: 'Sara Tavares', aliases: ['chamar a musica'], km: 40 },
      { name: 'Napa', aliases: ['deslocado'], km: 25 },
      { name: 'Carlos Paião', aliases: ['playback', 'carlos paiao'], km: 40 },
      { name: 'José Cid', aliases: ['um grande grande amor', 'jose cid'], km: 40 },
      { name: 'Tonicha', aliases: ['menina do alto da serra'], km: 55 },
      { name: 'Elisa', aliases: ['medo de sentir'], km: 75 },
      { name: 'Leonor Andrade', aliases: ['ha um mar que nos separa'], km: 75 },
      { name: 'Célia Lawson', aliases: ['antes do adeus', 'celia lawson'], km: 100 },
      { name: 'Dora', aliases: ['nao sejas mau para mim', 'voltarei'], km: 75 },
      { name: 'Da Vinci', aliases: ['conquistador'], km: 75 },
    ],
  },
  '001:4': {
    // Clubes da Primeira Liga
    add: [
      { name: 'Vitória de Setúbal', aliases: ['vitoria fc', 'setubal'], km: 25 },
      { name: 'Académica de Coimbra', aliases: ['academica'], km: 25 },
      { name: 'União de Leiria', aliases: ['leiria'], km: 40 },
      { name: 'Beira-Mar', aliases: ['beira mar'], km: 40 },
      { name: 'Leixões', aliases: ['leixoes'], km: 40 },
      { name: 'Olhanense', km: 55 },
      { name: 'Varzim', km: 55 },
      { name: 'Salgueiros', km: 55 },
      { name: 'Académico de Viseu', aliases: ['academico de viseu'], km: 55 },
      { name: 'Torreense', km: 55 },
      { name: 'Trofense', km: 75 },
      { name: 'Sporting da Covilhã', aliases: ['covilha'], km: 75 },
      { name: 'Sporting de Espinho', aliases: ['espinho'], km: 75 },
      { name: 'Barreirense', km: 75 },
      { name: 'Atlético CP', aliases: ['atletico'], km: 75 },
      { name: 'Campomaiorense', km: 100 },
      { name: 'União da Madeira', aliases: ['uniao da madeira'], km: 75 },
      { name: 'Tirsense', km: 100 },
      { name: 'Felgueiras', km: 100 },
    ],
  },
  '001:6': {
    // Rios de Portugal
    add: [
      { name: 'Homem', aliases: ['rio homem'], km: 75 },
      { name: 'Coura', aliases: ['rio coura'], km: 75 },
      { name: 'Este', aliases: ['rio este'], km: 75 },
      { name: 'Vizela', aliases: ['rio vizela'], km: 75 },
      { name: 'Sousa', aliases: ['rio sousa'], km: 75 },
      { name: 'Ferreira', aliases: ['rio ferreira'], km: 75 },
      { name: 'Alviela', aliases: ['rio alviela'], km: 75 },
      { name: 'Almonda', aliases: ['rio almonda'], km: 75 },
      { name: 'Alcoa', aliases: ['rio alcoa'], km: 100 },
      { name: 'Águeda', aliases: ['rio agueda'], km: 75 },
      { name: 'Antuã', aliases: ['rio antua'], km: 100 },
      { name: 'Caia', aliases: ['rio caia'], km: 75 },
      { name: 'Ardila', aliases: ['rio ardila'], km: 100 },
      { name: 'Odeleite', aliases: ['rio odeleite', 'ribeira de odeleite'], km: 75 },
      { name: 'Jamor', aliases: ['rio jamor'], km: 75 },
      { name: 'Sizandro', aliases: ['rio sizandro'], km: 100 },
      { name: 'Ocreza', aliases: ['rio ocreza'], km: 100 },
      { name: 'Seixe', aliases: ['ribeira de seixe', 'rio seixe'], km: 100 },
      { name: 'Maçãs', aliases: ['rio macas'], km: 100 },
    ],
  },

  // === #002: Tejo, Fado & Castelos ===
  '002:0': {
    // Cervejas, águas e refrigerantes
    add: [
      { name: 'Água de Carvalhelhos', aliases: ['carvalhelhos'], km: 55 },
      { name: 'Água do Gerês', aliases: ['geres', 'caldas do geres'], km: 55 },
      { name: 'Água de Melgaço', aliases: ['melgaco'], km: 75 },
      { name: 'Água Serra da Estrela', aliases: ['serra da estrela'], km: 40 },
      { name: 'Água de Salus', aliases: ['salus'], km: 75 },
      { name: 'Água Glaciar', aliases: ['glaciar'], km: 75 },
      { name: 'Água da Serra', km: 75 },
      { name: 'Guaraná Antárctica', km: 100 }, // wait — skip Brazilian
      { name: 'Meloa', aliases: ['sumo meloa'], km: 100 },
      { name: 'TriNaranjus', aliases: ['trina'], km: 55 },
      { name: 'Laranjada da Madeira', aliases: ['laranjada'], km: 55 },
      { name: 'Cerveja Nortada', aliases: ['nortada'], km: 75 },
      { name: 'Cerveja Mean Sardine', aliases: ['mean sardine'], km: 100 },
      { name: 'Cerveja Oitava Colina', aliases: ['oitava colina'], km: 100 },
      { name: 'Bohemia', aliases: ['sagres bohemia'], km: 40 },
      { name: 'Super Bock Stout', aliases: ['stout'], km: 40 },
      { name: 'Somersby', km: 55 },
      { name: 'Bandida do Pomar', aliases: ['bandida'], km: 55 },
      { name: 'Ucals', aliases: ['ucal'], km: 40 },
    ].filter((a) => a.name !== 'Guaraná Antárctica'),
  },
  '002:4': {
    // Medalhistas olímpicos — corrigir Francisco Lázaro (não ganhou medalha) e adicionar medalhistas reais
    remove: ['Francisco Lázaro'],
    nearMisses: [
      {
        text: 'Francisco Lázaro',
        aliases: ['lazaro'],
        reason: 'Herói olímpico de 1912 que faleceu na maratona de Estocolmo, mas não chegou a ganhar medalha!',
      },
      {
        text: 'Fernando Mamede',
        reason: 'Recordista mundial dos 10.000m, mas nunca conquistou uma medalha olímpica.',
      },
    ],
    add: [
      { name: 'José Manuel Quina', aliases: ['jose quina'], km: 100 },
      { name: 'José Beltrão', aliases: ['jose beltrao'], km: 100 },
      { name: 'Domingos de Sousa', km: 100 },
      { name: 'Aníbal de Almeida', aliases: ['anibal de almeida'], km: 100 },
      { name: 'Hélder Martins', aliases: ['helder martins'], km: 100 },
      { name: 'Borges d’Almeida', aliases: ['antonio borges'], km: 100 },
      { name: 'Mouzinho de Albuquerque', km: 100 },
      { name: 'Henrique Calado', km: 100 },
      { name: 'Paulo d’Eça Leal', km: 100 },
      { name: 'Frederico Paredes', km: 100 },
    ],
  },
  '002:6': {
    // Castelos de Portugal
    add: [
      { name: 'Castelo de Torres Vedras', aliases: ['torres vedras'], km: 40 },
      { name: 'Castelo de Estremoz', aliases: ['estremoz'], km: 40 },
      { name: 'Castelo de Tavira', aliases: ['tavira'], km: 40 },
      { name: 'Castelo de Loulé', aliases: ['loule'], km: 55 },
      { name: 'Castelo de Castro Marim', aliases: ['castro marim'], km: 55 },
      { name: 'Castelo de Moura', aliases: ['moura'], km: 55 },
      { name: 'Castelo de Serpa', aliases: ['serpa'], km: 55 },
      { name: 'Castelo de Montemor-o-Novo', aliases: ['montemor o novo'], km: 55 },
      { name: 'Castelo de Ourém', aliases: ['ourem'], km: 55 },
      { name: 'Castelo de Chaves', aliases: ['chaves'], km: 55 },
      { name: 'Castelo de Monsanto', aliases: ['monsanto'], km: 55 },
      { name: 'Castelo de Belmonte', aliases: ['belmonte'], km: 55 },
      { name: 'Castelo de Castelo Branco', aliases: ['castelo branco'], km: 55 },
      { name: 'Castelo de Vila Viçosa', aliases: ['vila vicosa'], km: 55 },
      { name: 'Castelo de Arraiolos', aliases: ['arraiolos'], km: 55 },
      { name: 'Castelo de Alcácer do Sal', aliases: ['alcacer do sal'], km: 55 },
      { name: 'Castelo de Santiago do Cacém', aliases: ['santiago do cacem'], km: 75 },
      { name: 'Castelo de Sines', aliases: ['sines'], km: 55 },
      { name: 'Castelo de São Filipe (Setúbal)', aliases: ['sao filipe', 'castelo de setubal'], km: 55 },
      { name: 'Castelo de Torres Novas', aliases: ['torres novas'], km: 75 },
      { name: 'Castelo de Penela', aliases: ['penela'], km: 75 },
      { name: 'Castelo da Lousã', aliases: ['lousa', 'castelo de arouce'], km: 75 },
      { name: 'Castelo de Lamego', aliases: ['lamego'], km: 75 },
      { name: 'Castelo de Montalegre', aliases: ['montalegre'], km: 75 },
      { name: 'Castelo de Valença', aliases: ['valenca'], km: 75 },
      { name: 'Castelo de Melgaço', aliases: ['melgaco'], km: 75 },
      { name: 'Castelo de Monção', aliases: ['moncao'], km: 75 },
      { name: 'Castelo de Vila Nova de Cerveira', aliases: ['cerveira'], km: 75 },
      { name: 'Castelo de Paderne', aliases: ['paderne'], km: 75 },
      { name: 'Castelo de Aljezur', aliases: ['aljezur'], km: 75 },
      { name: 'Castelo de Celorico da Beira', aliases: ['celorico da beira'], km: 100 },
      { name: 'Castelo de Linhares', aliases: ['linhares da beira'], km: 100 },
      { name: 'Castelo de Marialva', aliases: ['marialva'], km: 100 },
      { name: 'Castelo de Castelo Rodrigo', aliases: ['castelo rodrigo'], km: 100 },
      { name: 'Castelo de Penamacor', aliases: ['penamacor'], km: 100 },
      { name: 'Castelo de Noudar', aliases: ['noudar'], km: 100 },
    ],
  },

  // === #003: Minho, Queijos & Rock Português ===
  '003:0': {
    // Programas de TV portuguesa
    add: [
      { name: 'Casa dos Segredos', aliases: ['secret story'], km: 10 },
      { name: 'MasterChef Portugal', aliases: ['masterchef'], km: 25 },
      { name: 'Casados à Primeira Vista', aliases: ['casados a primeira vista'], km: 25 },
      { name: 'A Máscara', aliases: ['a mascara'], km: 25 },
      { name: 'Got Talent Portugal', aliases: ['got talent'], km: 25 },
      { name: 'Dança com as Estrelas', aliases: ['danca com as estrelas'], km: 40 },
      { name: 'Pesadelo na Cozinha', km: 25 },
      { name: 'Hell’s Kitchen', aliases: ['hells kitchen'], km: 40 },
      { name: 'Levanta-te e Ri', km: 25 },
      { name: 'Contra-Informação', aliases: ['contra informacao'], km: 40 },
      { name: 'Super Pai', km: 40 },
      { name: 'Maré Alta', aliases: ['mare alta'], km: 40 },
      { name: 'Você na TV', aliases: ['voce na tv'], km: 25 },
      { name: 'Dois às 10', aliases: ['dois as 10'], km: 40 },
      { name: 'Casa Feliz', km: 40 },
      { name: 'Praça da Alegria', aliases: ['praca da alegria'], km: 40 },
      { name: 'Telejornal', km: 25 },
      { name: 'Jornal da Noite', km: 25 },
      { name: 'Rabo de Peixe', km: 25 },
      { name: 'Festa é Festa', aliases: ['festa e festa'], km: 25 },
      { name: 'Camilo & Filho', aliases: ['camilo e filho'], km: 40 },
      { name: 'Os Contemporâneos', aliases: ['contemporaneos'], km: 55 },
      { name: 'Quem Quer Namorar com o Agricultor', aliases: ['o agricultor'], km: 40 },
      { name: 'Vila Faia', km: 55 },
    ],
  },
  '003:2': {
    // Bandas portuguesas
    add: [
      { name: 'Os Azeitonas', aliases: ['azeitonas'], km: 25 },
      { name: 'Anjos', km: 25 },
      { name: 'Excesso', km: 25 },
      { name: 'Santamaria', km: 25 },
      { name: 'Doce', km: 25 },
      { name: 'Expensive Soul', km: 25 },
      { name: 'Pólo Norte', aliases: ['polo norte'], km: 40 },
      { name: 'HMB', km: 40 },
      { name: 'The Black Mamba', aliases: ['black mamba'], km: 25 },
      { name: 'Wet Bed Gang', km: 25 },
      { name: 'Diabo na Cruz', km: 40 },
      { name: 'Ala dos Namorados', km: 40 },
      { name: 'Napa', km: 40 },
      { name: 'Karetus', km: 55 },
      { name: 'Mesa', km: 55 },
      { name: 'Jafumega', km: 55 },
      { name: 'Trabalhadores do Comércio', aliases: ['trabalhadores do comercio'], km: 75 },
      { name: 'Banda do Casaco', km: 75 },
      { name: 'Bizarra Locomotiva', km: 75 },
      { name: 'Ramp', km: 75 },
      { name: 'Paus', km: 75 },
      { name: 'Pluto', km: 75 },
      { name: 'Dealema', km: 55 },
      { name: 'Mind da Gap', km: 55 },
      { name: 'Fado Bicha', km: 75 },
      { name: 'Mler Ife Dada', km: 100 },
    ],
  },
  '003:4': {
    // Estádios em Portugal
    add: [
      { name: 'Estádio Municipal de Famalicão', aliases: ['famalicao', '22 de junho'], km: 40 },
      { name: 'Estádio Municipal de Arouca', aliases: ['arouca'], km: 55 },
      { name: 'Estádio Municipal de Portimão', aliases: ['portimao'], km: 55 },
      { name: 'Estádio de Pina Manique', aliases: ['pina manique', 'casa pia'], km: 55 },
      { name: 'Estádio Municipal de Rio Maior', aliases: ['rio maior'], km: 55 },
      { name: 'Estádio Parque Joaquim de Almeida Freitas', aliases: ['moreirense'], km: 75 },
      { name: 'Estádio João Cardoso', aliases: ['joao cardoso', 'tondela'], km: 75 },
      { name: 'Estádio do FC Vizela', aliases: ['vizela'], km: 75 },
      { name: 'Estádio do Varzim', aliases: ['varzim'], km: 75 },
      { name: 'Estádio Marcolino de Castro', aliases: ['marcolino de castro', 'feirense'], km: 75 },
      { name: 'Estádio do CD Aves', aliases: ['aves', 'vila das aves'], km: 75 },
      { name: 'Estádio Municipal 25 de Abril', aliases: ['penafiel'], km: 75 },
      { name: 'Estádio da Tapadinha', aliases: ['tapadinha'], km: 75 },
      { name: 'Estádio José Arcanjo', aliases: ['olhanense'], km: 100 },
    ],
  },
  '003:6': {
    // Serras de Portugal
    add: [
      { name: 'Serra de Montemuro', aliases: ['montemuro'], km: 55 },
      { name: 'Serra d’Arga', aliases: ['serra de arga', 'arga'], km: 55 },
      { name: 'Serra d’Ossa', aliases: ['serra de ossa', 'ossa'], km: 55 },
      { name: 'Serra de Valongo', aliases: ['valongo'], km: 55 },
      { name: 'Serra de Santa Justa', aliases: ['santa justa'], km: 75 },
      { name: 'Serra da Boa Viagem', aliases: ['boa viagem'], km: 75 },
      { name: 'Serra de Portel', aliases: ['portel'], km: 75 },
      { name: 'Serra da Gralheira', aliases: ['gralheira'], km: 100 },
      { name: 'Serra do Espinhaço de Cão', aliases: ['espinhaco de cao'], km: 100 },
      { name: 'Pico da Vara', km: 75 },
      { name: 'Serra de Santa Luzia', aliases: ['santa luzia'], km: 75 },
    ],
  },

  // === #004: Ilhas, Cafés & Vinhos ===
  '004:0': {
    // Formas de pedir café
    add: [
      { name: 'Café Normal', aliases: ['cafe', 'um cafe', 'expresso'], km: 10 },
      { name: 'Italiana', aliases: ['cafe a italiana'], km: 40 },
      { name: 'Café com Leite', aliases: ['cafe com leite'], km: 25 },
      { name: 'Galão Claro', aliases: ['galao claro'], km: 40 },
      { name: 'Galão Escuro', aliases: ['galao escuro'], km: 40 },
      { name: 'Bica Cheia', aliases: ['cheia'], km: 40 },
      { name: 'Pingo', aliases: ['um pingo'], km: 25 },
      { name: 'Cappuccino', km: 40 },
      { name: 'Americano', km: 55 },
      { name: 'Meia de Leite Clara', km: 55 },
      { name: 'Café Frio', aliases: ['cafe gelado'], km: 55 },
    ],
  },

  // === #005: EN2 ===
  '005:0': {
    // Gelados Olá
    add: [
      { name: 'Viennetta', aliases: ['vienetta'], km: 25 },
      { name: 'Magnum Amêndoa', aliases: ['magnum almond'], km: 25 },
      { name: 'Magnum Branco', km: 25 },
      { name: 'Magnum Double', km: 40 },
      { name: 'Ben & Jerry’s', aliases: ['ben and jerrys', 'ben jerrys'], km: 40 },
      { name: 'Swirl', km: 55 },
      { name: 'Romântica', aliases: ['romantica'], km: 75 },
      { name: 'Fruttare', km: 75 },
      { name: 'Bambino', km: 100 },
      { name: 'Popeye', km: 100 },
    ],
  },
  '005:5': {
    // Festas e romarias
    add: [
      { name: 'Festa do Avante!', aliases: ['festa do avante', 'avante'], km: 25 },
      { name: 'Viagem Medieval de Santa Maria da Feira', aliases: ['viagem medieval', 'feira medieval'], km: 40 },
      { name: 'Romaria de Nossa Senhora dos Remédios', aliases: ['remedios', 'lamego'], km: 40 },
      { name: 'Festa das Vindimas (Palmela)', aliases: ['festa das vindimas', 'vindimas'], km: 40 },
      { name: 'Festival do Marisco (Olhão)', aliases: ['festival do marisco'], km: 40 },
      { name: 'Festa do Mar (Cascais)', aliases: ['festas do mar'], km: 40 },
      { name: 'Feira da Golegã', aliases: ['golega', 'feira do cavalo'], km: 25 },
      { name: 'Festa da Cereja (Fundão)', aliases: ['festa da cereja'], km: 55 },
      { name: 'Festa da Castanha', aliases: ['magusto'], km: 40 },
      { name: 'Feira de Santa Iria', aliases: ['santa iria'], km: 55 },
      { name: 'Latada', aliases: ['festa das latas'], km: 40 },
      { name: 'Enterro da Gata', km: 55 },
      { name: 'Festa do Barrete Verde', aliases: ['barrete verde', 'alcochete'], km: 75 },
      { name: 'Feira da Ladra', km: 40 },
    ],
  },

  // === #006: Mar, Faróis & Memória ===
  '006:1': {
    // Cabos e faróis
    add: [
      { name: 'Farol de Sagres', aliases: ['sagres'], km: 40 },
      { name: 'Farol do Cabo da Roca', km: 25 },
      { name: 'Farol de Aveiro', km: 25 },
      { name: 'Farol de Alfanzina', aliases: ['alfanzina'], km: 75 },
      { name: 'Farol da Ponta da Piedade', aliases: ['ponta da piedade'], km: 40 },
      { name: 'Farol de Santa Maria (Culatra)', aliases: ['farol da culatra', 'ilha do farol'], km: 55 },
      { name: 'Farol de Esposende', aliases: ['esposende'], km: 75 },
      { name: 'Farol da Figueira da Foz', aliases: ['cabo mondego'], km: 55 },
      { name: 'Farol do Cabo Espichel', km: 40 },
      { name: 'Cabo da Praia', km: 100 },
      { name: 'Cabo Girão', aliases: ['girao'], km: 40 },
    ],
  },

  // === #008: HOJE (24 Dez) ===
  '008:0': {
    // Doces tradicionais portugueses
    add: [
      { name: 'Bolo de Arroz', km: 25 },
      { name: 'Pão de Deus', aliases: ['pao de deus'], km: 25 },
      { name: 'Bolo-Rainha', aliases: ['bolo rainha'], km: 25 },
      { name: 'Tarte de Amêndoa', aliases: ['tarte de amendoa'], km: 40 },
      { name: 'Tarte de Nata', km: 40 },
      { name: 'Pudim Flan', aliases: ['pudim de ovos', 'pudim'], km: 25 },
      { name: 'Mousse de Chocolate', km: 25 },
      { name: 'Coscorões', aliases: ['coscoroes', 'coscorao'], km: 40 },
      { name: 'Broas Castelares', aliases: ['broas de mel'], km: 40 },
      { name: 'Azevias', aliases: ['azevia'], km: 40 },
      { name: 'Farturas', aliases: ['fartura'], km: 40 },
      { name: 'Tripa de Aveiro', aliases: ['tripa'], km: 55 },
      { name: 'Folar da Páscoa', aliases: ['folar'], km: 40 },
      { name: 'Pastel de Feijão', aliases: ['pasteis de feijao'], km: 55 },
      { name: 'Guardanapo', km: 55 },
      { name: 'Palmier', aliases: ['palmier recheado'], km: 40 },
      { name: 'Mil-Folhas', aliases: ['mil folhas'], km: 40 },
      { name: 'Queijada de Pereira', km: 75 },
      { name: 'Malassadas', aliases: ['malassada'], km: 75 },
      { name: 'Formigos', aliases: ['mexidos'], km: 75 },
      { name: 'Lampreia de Ovos', km: 75 },
    ],
  },
  '008:6': {
    // Pratos salgados típicos portugueses
    add: [
      { name: 'Bitoque', aliases: ['prego no prato'], km: 10 },
      { name: 'Frango de Churrasco', aliases: ['frango assado', 'frango piri piri'], km: 10 },
      { name: 'Bacalhau Cozido', aliases: ['bacalhau com todos'], km: 10 },
      { name: 'Bacalhau com Broa', km: 25 },
      { name: 'Bacalhau à Zé do Pipo', aliases: ['ze do pipo'], km: 25 },
      { name: 'Bacalhau à Minhota', km: 25 },
      { name: 'Cabrito Assado', aliases: ['cabrito'], km: 25 },
      { name: 'Arroz de Polvo', km: 25 },
      { name: 'Pataniscas de Bacalhau', aliases: ['pataniscas'], km: 25 },
      { name: 'Pastéis de Bacalhau', aliases: ['bolinhos de bacalhau'], km: 25 },
      { name: 'Feijoada à Portuguesa', aliases: ['feijoada'], km: 25 },
      { name: 'Dobrada', aliases: ['dobrada a moda do porto'], km: 40 },
      { name: 'Rancho à Portuguesa', aliases: ['rancho'], km: 40 },
      { name: 'Jardineira', aliases: ['jardineira de vitela'], km: 40 },
      { name: 'Empadão de Carne', aliases: ['empadao'], km: 40 },
      { name: 'Massada de Peixe', aliases: ['massada de tamboril'], km: 40 },
      { name: 'Açorda de Marisco', aliases: ['acorda de marisco'], km: 40 },
      { name: 'Canja de Galinha', aliases: ['canja'], km: 25 },
      { name: 'Sopa de Cação', aliases: ['sopa de cacao'], km: 40 },
      { name: 'Gaspacho Alentejano', aliases: ['gaspacho'], km: 40 },
      { name: 'Pica-Pau', aliases: ['pica pau'], km: 25 },
      { name: 'Moelas', km: 25 },
      { name: 'Prego no Pão', aliases: ['prego'], km: 25 },
      { name: 'Cachorrinho', aliases: ['cachorrinho a gazela'], km: 40 },
      { name: 'Pastel de Chaves', km: 55 },
      { name: 'Bola de Lamego', aliases: ['bola de carne'], km: 55 },
      { name: 'Lulas Recheadas', aliases: ['lulas grelhadas'], km: 40 },
      { name: 'Carapaus Alimados', km: 75 },
      { name: 'Roupa Velha', km: 40 },
    ],
  },

  // === #014: Metro de Lisboa & Porto ===
  '014:1': {
    add: [
      { name: 'Telheiras', km: 40 },
      { name: 'Lumiar', km: 40 },
      { name: 'Senhor Roubado', km: 40 },
      { name: 'Pontinha', km: 40 },
      { name: 'Carnide', km: 55 },
      { name: 'Alto dos Moinhos', km: 55 },
      { name: 'Laranjeiras', km: 55 },
      { name: 'Praça de Espanha', aliases: ['praca de espanha'], km: 40 },
      { name: 'Parque', km: 40 },
      { name: 'Avenida', km: 40 },
      { name: 'Terreiro do Paço', aliases: ['terreiro do paco'], km: 25 },
      { name: 'Cabo Ruivo', km: 55 },
      { name: 'Olivais', km: 55 },
      { name: 'Roma', km: 40 },
      { name: 'Campo Pequeno', km: 25 },
      { name: 'Cidade Universitária', aliases: ['cidade universitaria'], km: 40 },
      { name: 'Arroios', km: 40 },
      { name: 'Faria Guimarães', aliases: ['faria guimaraes'], km: 55 },
      { name: 'Marquês (Porto)', aliases: ['marques'], km: 55 },
      { name: 'Combatentes', km: 55 },
      { name: 'Salgueiros', km: 75 },
      { name: 'Pólo Universitário', aliases: ['polo universitario'], km: 55 },
      { name: 'IPO', km: 75 },
      { name: 'Câmara de Gaia', aliases: ['camara de gaia'], km: 55 },
      { name: 'General Torres', km: 55 },
      { name: 'Jardim do Morro', km: 40 },
      { name: 'Carolina Michaelis', km: 55 },
      { name: 'Francos', km: 75 },
      { name: 'Ramalde', km: 75 },
      { name: 'Viso', km: 75 },
      { name: 'Sete Bicas', km: 55 },
      { name: 'Estádio do Mar', aliases: ['estadio do mar'], km: 75 },
      { name: 'Brito Capelo', km: 75 },
      { name: 'Matosinhos Mercado', km: 75 },
      { name: 'Póvoa de Varzim', aliases: ['povoa de varzim'], km: 55 },
      { name: 'Vila do Conde', km: 55 },
      { name: 'Fânzeres', aliases: ['fanzeres'], km: 75 },
      { name: 'Contumil', km: 75 },
      { name: 'Heroísmo', aliases: ['heroismo'], km: 75 },
      { name: 'Campo 24 de Agosto', km: 55 },
      { name: 'Lapa', km: 55 },
    ],
  },
};

export function applyAuditExpansions(journeys) {
  return journeys.map((j) => {
    let touched = false;
    const questions = j.questions.map((q, qi) => {
      const patch = EXPANSIONS[`${j.id}:${qi}`];
      if (!patch) return q;
      touched = true;

      const removeSet = new Set((patch.remove || []).map(normalizePt));
      const merged = (q.answers || []).filter((a) => !removeSet.has(normalizePt(a.name)));
      const byNorm = new Map();
      merged.forEach((a, i) => {
        const k = normalizePt(a.name);
        if (k && !byNorm.has(k)) byNorm.set(k, i);
      });

      for (const addAns of patch.add || []) {
        const k = normalizePt(addAns.name);
        if (!k) continue;
        if (byNorm.has(k)) {
          const idx = byNorm.get(k);
          const cur = merged[idx];
          const aliasSet = new Set([...(cur.aliases || []), ...(addAns.aliases || [])]);
          if (aliasSet.size > 0) {
            merged[idx] = { ...cur, aliases: Array.from(aliasSet) };
          }
        } else {
          byNorm.set(k, merged.length);
          merged.push(addAns);
        }
      }

      const nearMisses = patch.nearMisses
        ? [...(q.nearMisses || []), ...patch.nearMisses]
        : q.nearMisses;

      return {
        ...q,
        answers: merged,
        ...(nearMisses ? { nearMisses } : {}),
      };
    });

    return touched ? { ...j, questions } : j;
  });
}
