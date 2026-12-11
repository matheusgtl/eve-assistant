// vigia.js — o LaunchAgent que reabre a Sexta-Feira se ela cair (11/12/2026).
//
// Antes, "Abrir junto com o Mac" era um item de início de sessão
// (`app.setLoginItemSettings`): abria no login e pronto. Se ela travasse às 3 h
// da manhã, ficava fechada até ele voltar. Agora a mesma opção registra um
// LaunchAgent em ~/Library/LaunchAgents com KeepAlive: o launchd abre a Sexta no
// login e a reabre se ela cair. Os dois juntos abririam duas cópias, então ligar
// o vigia desliga o item de login (o main faz isso em `definirAbrirNoLogin`).
//
// Três decisões:
//   - `KeepAlive.SuccessfulExit = false`: só reabre se ela sair com ERRO (queda,
//     sinal, código diferente de 0). ⌘Q e "Sair" saem com 0 e ficam fechados;
//     senão não haveria jeito de fechar, e o `npm run install-app`, que exige o
//     app fechado, nunca rodaria.
//   - O launchd roda o EXECUTÁVEL de dentro do .app, não `open -a`: com `open`
//     o processo vigiado seria o `open`, que termina na hora, e a vigia não
//     veria nada.
//   - `--vigia` no fim dos argumentos: aberta pelo launchd ela começa só no olho
//     da barra de menus, e a segunda cópia (a trava de uma cópia só) não puxa a
//     janela da primeira para a frente.

const fs = require("node:fs");
const path = require("node:path");
const os = require("node:os");
const { execFile } = require("node:child_process");

const ROTULO = "com.matheus.eve.vigia";
const ARGUMENTO = "--vigia";
// O launchd espera isto entre uma queda e a reabertura (o padrão é 10 s). Se
// ela cair em laço, isso impede que ela consuma o Mac abrindo e caindo.
const INTERVALO_S = 15;

const caminhoDoPlist = (home = os.homedir()) => path.join(home, "Library", "LaunchAgents", `${ROTULO}.plist`);

const xml = (s) => String(s).replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

function plistDoVigia({ executavel, log }) {
  if (!executavel || !path.isAbsolute(executavel)) throw new Error("o vigia precisa do caminho absoluto do executável");
  const saida = log
    ? `  <key>StandardOutPath</key>\n  <string>${xml(log)}</string>\n  <key>StandardErrorPath</key>\n  <string>${xml(log)}</string>\n`
    : "";
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>Label</key>
  <string>${ROTULO}</string>
  <key>ProgramArguments</key>
  <array>
    <string>${xml(executavel)}</string>
    <string>${ARGUMENTO}</string>
  </array>
  <key>RunAtLoad</key>
  <true/>
  <key>KeepAlive</key>
  <dict>
    <key>SuccessfulExit</key>
    <false/>
  </dict>
  <key>ThrottleInterval</key>
  <integer>${INTERVALO_S}</integer>
  <key>LimitLoadToSessionType</key>
  <string>Aqua</string>
  <key>ProcessType</key>
  <string>Interactive</string>
${saida}</dict>
</plist>
`;
}

const abertaPeloVigia = (argv = process.argv) => argv.includes(ARGUMENTO);

/// `executar(cmd, args)` devolve uma promessa; nos testes é falso, aqui é o
/// launchctl de verdade. Erro do launchctl não derruba: o plist em disco já
/// vale a partir do próximo login.
function executarDeVerdade(cmd, args) {
  return new Promise((resolve) => {
    execFile(cmd, args, { timeout: 5000 }, (err, stdout, stderr) =>
      resolve({ ok: !err, saida: String(stderr || stdout || err?.message || "").trim() })
    );
  });
}

class Vigia {
  constructor({ executavel, log = null, home = os.homedir(), uid = process.getuid?.(), executar = executarDeVerdade, arquivos = fs } = {}) {
    this.executavel = executavel;
    this.logPath = log;
    this.caminho = caminhoDoPlist(home);
    this.dominio = `gui/${uid}`;
    this.executar = executar;
    this.fs = arquivos;
  }

  instalado() {
    return this.fs.existsSync(this.caminho);
  }

  /// O plist em disco é o desta versão (mesmo executável)? Mudou o lugar do
  /// app, ele é regravado.
  atualizado() {
    try {
      return this.fs.readFileSync(this.caminho, "utf8") === plistDoVigia({ executavel: this.executavel, log: this.logPath });
    } catch {
      return false;
    }
  }

  /// Grava o plist e carrega o job. Carregar roda o app (RunAtLoad) uma vez:
  /// essa cópia encontra a trava de uma cópia só e sai com 0, então o launchd
  /// não insiste. A partir do próximo login é ele quem abre e vigia.
  async ligar() {
    const conteudo = plistDoVigia({ executavel: this.executavel, log: this.logPath });
    this.fs.mkdirSync(path.dirname(this.caminho), { recursive: true });
    const tinha = this.instalado();
    if (tinha && this.atualizado()) return { ok: true, mudou: false };
    if (tinha) await this.executar("launchctl", ["bootout", `${this.dominio}/${ROTULO}`]);
    this.fs.writeFileSync(this.caminho, conteudo);
    const r = await this.executar("launchctl", ["bootstrap", this.dominio, this.caminho]);
    return { ok: true, mudou: true, carregado: r.ok, aviso: r.ok ? null : r.saida };
  }

  /// Apaga o plist. Se ESTA cópia foi aberta pelo launchd, tirar o job agora a
  /// mataria; aí o job sai junto com ela (`sairDoLaunchd` no will-quit).
  async desligar({ souDoVigia = false } = {}) {
    const tinha = this.instalado();
    if (tinha) this.fs.unlinkSync(this.caminho);
    if (souDoVigia) return { ok: true, depois: true };
    if (tinha) await this.executar("launchctl", ["bootout", `${this.dominio}/${ROTULO}`]);
    return { ok: true, depois: false };
  }

  sairDoLaunchd() {
    return this.executar("launchctl", ["bootout", `${this.dominio}/${ROTULO}`]);
  }
}

module.exports = { Vigia, plistDoVigia, abertaPeloVigia, caminhoDoPlist, ROTULO, ARGUMENTO, INTERVALO_S };
