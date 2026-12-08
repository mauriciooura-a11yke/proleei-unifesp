/**
 * PROLEEI 2027 - Biblioteca de validação (CPF, nome, e-mail)
 *
 * JavaScript puro, sem dependências do Apps Script, para rodar igual no
 * servidor (GAS) e no navegador. Toda função retorna um objeto:
 *   { ok: boolean, valor: string|null, erros: string[], avisos: string[] }
 *
 * "erros" bloqueiam o salvamento. "avisos" só informam (usados na importação).
 */

var Validacao = (function () {

  // ---------------------------------------------------------------- CPF

  /**
   * Valida e padroniza um CPF para 000.000.000-00.
   * @param {*} entrada  texto ou número vindo do formulário/planilha
   * @param {{restaurarZeros?: boolean}} [opcoes]
   *   restaurarZeros: quando true (usado na importação), CPFs com 9 ou 10
   *   dígitos recebem zeros à esquerda e geram um aviso. Planilhas costumam
   *   perder os zeros iniciais ao tratar o CPF como número.
   */
  function validarCpf(entrada, opcoes) {
    opcoes = opcoes || {};
    var r = { ok: false, valor: null, erros: [], avisos: [] };

    if (entrada === null || entrada === undefined || String(entrada).trim() === '') {
      r.erros.push('CPF não informado.');
      return r;
    }

    var texto = String(entrada).trim();
    if (/[^\d.\-\s]/.test(texto)) {
      r.erros.push('CPF contém caracteres inválidos.');
      return r;
    }

    var d = texto.replace(/\D/g, '');

    if (d.length < 11 && opcoes.restaurarZeros && d.length >= 9) {
      d = ('00000000000' + d).slice(-11);
      r.avisos.push('Zeros à esquerda restaurados no CPF.');
    }

    if (d.length !== 11) {
      r.erros.push('CPF deve ter 11 dígitos.');
      return r;
    }
    if (/^(\d)\1{10}$/.test(d)) {
      r.erros.push('CPF inválido (todos os dígitos iguais).');
      return r;
    }
    if (!digitosVerificadoresCpfOk(d)) {
      r.erros.push('CPF inválido (dígitos verificadores não conferem).');
      return r;
    }

    r.ok = true;
    r.valor = formatarCpf(d);
    return r;
  }

  function digitosVerificadoresCpfOk(d) {
    function dv(base) {
      var soma = 0;
      for (var i = 0; i < base.length; i++) {
        soma += Number(base.charAt(i)) * (base.length + 1 - i);
      }
      var resto = (soma * 10) % 11;
      return resto === 10 ? 0 : resto;
    }
    var d1 = dv(d.slice(0, 9));
    var d2 = dv(d.slice(0, 9) + d1);
    return d1 === Number(d.charAt(9)) && d2 === Number(d.charAt(10));
  }

  function formatarCpf(onzeDigitos) {
    return onzeDigitos.slice(0, 3) + '.' + onzeDigitos.slice(3, 6) + '.' +
           onzeDigitos.slice(6, 9) + '-' + onzeDigitos.slice(9, 11);
  }

  /** Só dígitos; útil para comparar CPFs e montar chaves de busca. */
  function cpfSomenteDigitos(cpf) {
    return String(cpf === null || cpf === undefined ? '' : cpf).replace(/\D/g, '');
  }

  // --------------------------------------------------------------- NOME

  var PARTICULAS = { 'da': 1, 'de': 1, 'do': 1, 'das': 1, 'dos': 1, 'e': 1,
                     'di': 1, 'du': 1, 'del': 1, 'della': 1, 'la': 1 };

  /**
   * Valida e padroniza nome completo.
   * @param {*} entrada
   * @param {{modo?: 'manual'|'importacao'}} [opcoes]
   *   modo 'manual' (padrão): abreviação/inicial isolada BLOQUEIA.
   *   modo 'importacao': abreviação gera AVISO e a linha segue.
   */
  function validarNome(entrada, opcoes) {
    opcoes = opcoes || {};
    var modo = opcoes.modo === 'importacao' ? 'importacao' : 'manual';
    var r = { ok: false, valor: null, erros: [], avisos: [] };

    if (entrada === null || entrada === undefined || String(entrada).trim() === '') {
      r.erros.push('Nome não informado.');
      return r;
    }

    var texto = String(entrada).replace(/\s+/g, ' ').trim();

    // Letras (com acentos), espaço, ponto (para detectar abreviação),
    // hífen e apóstrofo. Qualquer outra coisa é erro.
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿĀ-ſ .'’\-]+$/.test(texto)) {
      r.erros.push('Nome contém caracteres inválidos (números ou símbolos).');
      return r;
    }

    var tokens = texto.split(' ');
    if (tokens.length < 2) {
      r.erros.push('Informe o nome completo (nome e sobrenome).');
      return r;
    }

    var abreviacoes = [];
    tokens.forEach(function (t) {
      var semPonto = t.replace(/\./g, '');
      var ehParticula = PARTICULAS[semPonto.toLowerCase()] === 1 && t.indexOf('.') === -1;
      var letras = semPonto.replace(/[^A-Za-zÀ-ÖØ-öø-ÿĀ-ſ]/g, '');
      if (!ehParticula && (t.indexOf('.') !== -1 || letras.length <= 1)) {
        abreviacoes.push(t);
      }
    });

    if (abreviacoes.length > 0) {
      var msg = 'Nome com abreviação ou inicial isolada (' + abreviacoes.join(', ') +
                '). Use o nome por extenso.';
      if (modo === 'manual') {
        r.erros.push(msg);
        return r;
      }
      r.avisos.push(msg);
    }

    // Pelo menos dois tokens que não sejam partículas.
    var relevantes = tokens.filter(function (t) {
      return PARTICULAS[t.toLowerCase()] !== 1;
    });
    if (relevantes.length < 2) {
      r.erros.push('Informe o nome completo (nome e sobrenome).');
      return r;
    }

    r.valor = tokens.map(function (t, i) {
      var minusculo = t.toLowerCase();
      if (i > 0 && PARTICULAS[minusculo] === 1) return minusculo;
      return capitalizarToken(minusculo);
    }).join(' ');

    r.ok = true;
    return r;
  }

  // Capitaliza cada trecho separado por hífen ou apóstrofo (D'Ávila, Ana-Maria).
  function capitalizarToken(t) {
    return t.replace(/(^|[\-'’])([a-zà-öø-ÿĀ-ſ])/g, function (m, sep, letra) {
      return sep + letra.toUpperCase();
    });
  }

  // ------------------------------------------------------------- E-MAIL

  /**
   * Valida formato de e-mail e normaliza para minúsculas.
   * Não verifica se a caixa existe, só se o formato é plausível.
   */
  function validarEmail(entrada) {
    var r = { ok: false, valor: null, erros: [], avisos: [] };

    if (entrada === null || entrada === undefined || String(entrada).trim() === '') {
      r.erros.push('E-mail não informado.');
      return r;
    }

    var e = String(entrada).trim().toLowerCase();

    if (/\s/.test(e)) { r.erros.push('E-mail não pode conter espaços.'); return r; }
    if (e.length > 254) { r.erros.push('E-mail muito longo.'); return r; }

    var partes = e.split('@');
    if (partes.length !== 2) {
      r.erros.push('E-mail deve conter exatamente um @.');
      return r;
    }
    var local = partes[0], dominio = partes[1];

    if (!local) { r.erros.push('E-mail sem a parte antes do @.'); return r; }
    if (local.length > 64) { r.erros.push('Parte antes do @ muito longa.'); return r; }
    if (!/^[a-z0-9!#$%&'*+\/=?^_`{|}~.\-]+$/.test(local)) {
      r.erros.push('E-mail contém caracteres inválidos antes do @.');
      return r;
    }
    if (local.charAt(0) === '.' || local.charAt(local.length - 1) === '.' || local.indexOf('..') !== -1) {
      r.erros.push('E-mail com pontos mal posicionados antes do @.');
      return r;
    }

    if (!dominio) { r.erros.push('E-mail sem domínio depois do @.'); return r; }
    if (dominio.indexOf('.') === -1) {
      r.erros.push('O domínio do e-mail deve conter pelo menos um ponto (ex.: unifesp.br).');
      return r;
    }
    var rotulos = dominio.split('.');
    for (var i = 0; i < rotulos.length; i++) {
      var rot = rotulos[i];
      if (!rot) { r.erros.push('Domínio do e-mail com pontos mal posicionados.'); return r; }
      if (!/^[a-z0-9]([a-z0-9\-]*[a-z0-9])?$/.test(rot)) {
        r.erros.push('Domínio do e-mail contém caracteres inválidos.');
        return r;
      }
    }
    if (!/^[a-z]{2,}$/.test(rotulos[rotulos.length - 1])) {
      r.erros.push('Final do domínio inválido (ex.: .br, .com).');
      return r;
    }

    r.ok = true;
    r.valor = e;
    return r;
  }


  // ------------------------------------------------ NOME DE LUGAR (polo, município)

  /**
   * Valida nome de polo ou município. Aceita letras, números, espaço e - ' . ( ).
   * Só re-capitaliza quando o texto veio TODO em maiúsculas ou TODO em minúsculas;
   * se a pessoa digitou com capitalização própria (ex.: "Santa Bárbara d'Oeste"),
   * preserva o que foi digitado.
   */
  function validarNomeLugar(entrada, rotulo) {
    rotulo = rotulo || 'Nome';
    var r = { ok: false, valor: null, erros: [], avisos: [] };

    if (entrada === null || entrada === undefined || String(entrada).trim() === '') {
      r.erros.push(rotulo + ' não informado.');
      return r;
    }
    var t = String(entrada).replace(/\s+/g, ' ').trim();

    if (t.length < 2) { r.erros.push(rotulo + ' muito curto.'); return r; }
    if (t.length > 100) { r.erros.push(rotulo + ' muito longo (máximo de 100 caracteres).'); return r; }
    if (!/^[A-Za-zÀ-ÖØ-öø-ÿĀ-ſ0-9 .'’\-()]+$/.test(t)) {
      r.erros.push(rotulo + ' contém caracteres inválidos.');
      return r;
    }
    if (!/[A-Za-zÀ-ÖØ-öø-ÿĀ-ſ]/.test(t)) {
      r.erros.push(rotulo + ' deve conter letras.');
      return r;
    }

    if (t === t.toLowerCase() || t === t.toUpperCase()) {
      t = t.toLowerCase().split(' ').map(function (p, i) {
        return i > 0 && PARTICULAS[p] === 1 ? p : capitalizarToken(p);
      }).join(' ');
    }

    r.ok = true;
    r.valor = t;
    return r;
  }

  /**
   * Data de nascimento no padrão dd/mm/aaaa. Aceita d/m/aaaa, separadores - . e aaaa-mm-dd.
   * Rejeita data inexistente (31/02), futura ou anterior a 1900. Idade estranha só gera aviso.
   * Vazio é erro ("não informada"); quem tratar como opcional deve checar o vazio antes.
   */
  function ehData(x) { return Object.prototype.toString.call(x) === '[object Date]'; }

  function validarDataNascimento(entrada, hoje) {
    var r = { ok: false, valor: null, erros: [], avisos: [] };
    if (ehData(entrada) && !isNaN(entrada.getTime())) {
      entrada = ('0' + entrada.getDate()).slice(-2) + '/' + ('0' + (entrada.getMonth() + 1)).slice(-2) + '/' + entrada.getFullYear();
    }
    if (entrada === null || entrada === undefined || String(entrada).trim() === '') {
      r.erros.push('Data de nascimento não informada.');
      return r;
    }
    var t = String(entrada).trim();
    var d, m, a, k;
    if ((k = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t))) { a = +k[1]; m = +k[2]; d = +k[3]; }
    else if ((k = /^(\d{1,2})[\/\-.](\d{1,2})[\/\-.](\d{4})$/.exec(t))) { d = +k[1]; m = +k[2]; a = +k[3]; }
    else if ((k = /^(\d{2})(\d{2})(\d{4})$/.exec(t))) { d = +k[1]; m = +k[2]; a = +k[3]; }
    else {
      r.erros.push('Data de nascimento deve estar no formato dd/mm/aaaa.');
      return r;
    }
    var dt = new Date(a, m - 1, d);
    if (m < 1 || m > 12 || d < 1 || dt.getFullYear() !== a || dt.getMonth() !== m - 1 || dt.getDate() !== d) {
      r.erros.push('Data de nascimento inexistente.');
      return r;
    }
    var ref = ehData(hoje) ? hoje : new Date();
    var hojeZero = new Date(ref.getFullYear(), ref.getMonth(), ref.getDate());
    if (dt > hojeZero) { r.erros.push('Data de nascimento não pode ser futura.'); return r; }
    if (a < 1900) { r.erros.push('Data de nascimento anterior a 1900.'); return r; }
    var idade = ref.getFullYear() - a - ((ref.getMonth() < m - 1 || (ref.getMonth() === m - 1 && ref.getDate() < d)) ? 1 : 0);
    if (idade < 16) r.avisos.push('Idade menor que 16 anos. Confira a data.');
    else if (idade > 90) r.avisos.push('Idade maior que 90 anos. Confira a data.');
    r.ok = true;
    r.valor = ('0' + d).slice(-2) + '/' + ('0' + m).slice(-2) + '/' + a;
    return r;
  }

  return {
    validarCpf: validarCpf,
    formatarCpf: formatarCpf,
    cpfSomenteDigitos: cpfSomenteDigitos,
    validarNome: validarNome,
    validarNomeLugar: validarNomeLugar,
    validarEmail: validarEmail,
    validarDataNascimento: validarDataNascimento
  };
})();
