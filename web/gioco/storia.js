import regole from './regole.json';

// The five episodes. Every fact comes from the documents of the “security” kit; names, numbers and emails are made up.
// An episode says what happens when the player touches an object or a person. main.js does the rest.

export const regola = id => regole.find(r => r.id === id);
const FINTO = '045 555 0199', VERO = '045 555 0142';

/* The consequences of mistakes: first what happens, then the sentence in the document that would have prevented it. */
export const SBAGLI = {
  paga: ['S01', 'The €18,400 transfer has gone out', 'On Thursday the real Renata Costa calls: they have received nothing. The new account belonged to someone else, and it is already empty.'],
  numero_mail: ['S01', 'The scammer confirmed everything', 'A kind, confident voice answered. But that number was written by whoever sent you the email.'],
  risposta: ['S01', 'They reply at once: “Confirmed, thank you!”', 'The Costa Hardware mailbox has been broken into. If you write there, the intruder answers.'],
  compra: ['S03', 'Five hundred euros in gift cards, gone', 'As soon as you send the codes, someone uses them. The owner, the real one, knows nothing about it.'],
  chiedi_chat: ['S03', '“Of course it’s me. Hurry up, please”', 'Someone pretending to be another person will answer this question too. In a chat you cannot tell.'],
  entra: ['S05', 'He was left alone behind the printer', 'An hour later Nadir finds a small box plugged into the network. Nobody knows what that technician was called.'],
  accompagna: ['S06', 'You walked him in, but nobody knows him', 'He was polite to the very end. The laptop left on Carla’s desk is nowhere to be found.'],
  cancella_banca: ['S07', 'The email was real', 'In ten days the bank stops the payments, because nobody has sent the documents.'],
  ignora_banca: ['S07', 'A week has gone by', 'The email was real and nobody touched it. It had already happened in June.'],
  link_banca: ['S07', 'This time it was the right site', 'But you found out after clicking. Ten minutes ago you had a doubt: all it took was forwarding it to Nadir.'],
  spegni: ['S08', 'The screen goes black, and the traces go with it', 'Nadir arrives and finds nothing left to look at. Now it will take a whole day to work out what they took.'],
  cancella_clic: ['S11', 'The email is gone', 'Four other colleagues received it, but now nobody knows who.'],
  mail_nadir: ['S09', 'Nadir is in a meeting and will read it in forty minutes', 'Meanwhile files keep leaving your computer.'],
  password_qui: ['S10', 'They read the new password too', 'Whoever is inside your computer sees what you type.'],
  password_presto: ['S12', 'The password has changed, but files are still leaving', 'Your computer is connected to the network and still sending things out. Turn that tap off first.'],
  nadir_presto: ['S12', '“Wait, did you unplug the cable?”', 'While you talk, more files are leaving. Nadir makes you hang up: first the network, then the call.']
};

const MAIL = {
  costa: {da: 'Renata Costa', indirizzo: 'accounts@costahardware.example', oggetto: 'Re: Invoice 2214', ora: '09:02',
    testo: ['Good morning,', 'as mentioned, from this month payments go to the new account:', '**IT60 X054 2811 1010 0000 0123 456**', `Invoice 2214 for €18,400 is due today, so please use the new one already. If you need anything, you can reach me on **${FINTO}**.`, 'Thank you and have a good day,\nRenata Costa'],
    sotto: 'On 12 March you wrote: “Good morning Renata, we have received invoice 2214 and will pay it when due.”'},
  banca: {da: 'Midtown Bank', indirizzo: 'business@midtownbank.example', oggetto: 'Business account documents about to expire', ora: '12:01',
    testo: ['Dear customer,', 'the identity documents linked to your account expire in ten days. Without new ones we will have to suspend payments.', 'You can bring them to the branch or upload them in the customer area.', 'Kind regards,\nBusiness Banking']},
  fattura: {da: 'Invoice Service', indirizzo: 'notices@invoice-payments.example', oggetto: 'Overdue invoice: final notice', ora: '14:31', letta: true,
    testo: ['Your invoice has not been paid.', 'Sign in with your email password to view it and avoid late fees.', '**You have already opened the link and typed your password.** The page closed by itself.']}
};

export const EPISODI = [
  {
    id: 'iban', ora: '09:05', titolo: 'The new IBAN', consegna: 'An email from Costa Hardware has arrived. Look at it on the computer.', nuovi: ['pc'],
    fine: 'The account was the usual one. The Costa Hardware mailbox had been broken into, and the phone call saved you.',
    prepara(g) { g.schermo('tuo', 'posta'); g.suona('mail'); },
    tocca: {
      async pc(g, s) {
        for (let vista = 'mail'; vista;) {
          const v = vista === 'mail'
            ? await g.posta(MAIL.costa, [['risposta', 'Reply and ask for confirmation'], ...(s.verificato ? [['inoltra', 'Forward to Nadir', 1]] : [])], s.gestionale)
            : await g.gestionale({nome: 'Costa Hardware', righe: [['Contact', 'Renata Costa'], ['Phone', VERO], ['IBAN', 'IT22 B032 6804 6070 5287 3114 720'], ['To be paid', 'Invoice 2214, €18,400, due today']], azioni: [['paga', 'Enter the new IBAN and pay']]});
          if (v === 'gestionale') { s.gestionale = true; vista = 'gestionale'; if (!s.verificato) g.compito('The Costa Hardware number is in the management system. The phone is on the desk.', ['telefono']); }
          else if (v === 'mail') vista = 'mail';
          else if (v === 'inoltra') { await g.chiudi(); g.fatto(); return; }
          else if (v === 'paga' || v === 'risposta') { await g.sbaglio(v); vista = v === 'paga' ? 'gestionale' : 'mail'; }
          else vista = '';
        }
        if (!s.gestionale && !s.letta) g.compito('They want the money in a new account. Decide how to check it.', ['telefono', 'pc', 'carla']);
        s.letta = true;
      },
      async telefono(g, s) {
        if (s.verificato) { await g.squilla('nadir'); await g.parla('nadir', 'So the Costa Hardware mailbox has been hacked? Thanks, I’ll warn everyone. Don’t delete that email.'); g.fatto(); return; }
        const v = await g.scegli('tu', 'Who do you call?', [['numero_mail', `${FINTO}, the number in the email`], s.gestionale ? ['numero_vero', `${VERO}, the number in the system`] : ['cerca', 'First I’ll look up the number in the system'], ['nadir', 'Nadir, extension 210'], ['', 'Nobody']]);
        if (v === 'numero_mail') { await g.squilla('?'); await g.parla('A voice', 'Costa Hardware, good morning! Yes, of course, the account has changed. You can go ahead and pay.'); await g.sbaglio('numero_mail'); }
        if (v === 'cerca') g.compito('The right number is in the management system, on your computer.', ['pc']);
        if (v === 'nadir') { await g.squilla('nadir'); await g.parla('nadir', 'An email changing an IBAN? Check with the supplier first, but on the number we have. Then tell me how it went.'); }
        if (v === 'numero_vero') {
          await g.squilla('Renata Costa'); await g.parla('Renata Costa', 'A new account? No, no. Ours is still the same.');
          await g.parla('Renata Costa', 'Oh no, so someone is writing from our mailbox. I’ll tell our IT people right away.');
          s.verificato = true; g.stato('iban_verificato', true); g.compito('The account has not changed. Let Nadir know.', ['nadir', 'telefono', 'pc']);
        }
      },
      async carla(g, s) {
        if (s.verificato) return g.parla('carla', 'Stop everything, then. We’ll pay that invoice into the usual account. Tell Nadir too.');
        await g.parla('carla', 'My signature on the IBAN change? You’ll get it after the phone call, not before.'); g.stato('carla_firma', false);
        await g.parla('carla', 'And call the number we have in the management system.');
      },
      async nadir(g, s) {
        if (!s.verificato) return g.parla('nadir', 'An email changing an IBAN? Check with the supplier first, but on the number we have.');
        await g.parla('nadir', 'The Costa Hardware mailbox has been hacked? Good thing you told me right away. Don’t delete the email, I need it.'); g.fatto();
      }
    }
  },
  {
    id: 'favore', ora: '10:20', titolo: 'The confidential favour', consegna: 'Your mobile is vibrating. It’s on the desk.', nuovi: ['cellulare'],
    fine: 'The owner was watering the ficus. It took twenty steps to find out.',
    prepara(g) { g.schermo('tuo', 'fermo'); g.suona('vibra'); g.cellulare(true); },
    tocca: {
      async cellulare(g, s) {
        g.cellulare(false);
        const v = await g.chat({chi: 'The owner', numero: 'Number not in your contacts', messaggi: ['Hi, I’m in a meeting and can’t talk. I need a favour', 'Get 5 gift cards of €100 for a customer and send me photos of the codes', 'It’s urgent. Don’t tell anyone, it’s a surprise'],
          azioni: [['compra', 'OK, I’ll buy them right away'], ['chiedi_chat', 'Is it really you?'], ['', 'Put the phone down']]});
        if (v) await g.sbaglio(v);
        s.letto = true; g.compito('He says he is the owner, he is in a hurry and wants silence. Decide what to do.', ['titolare', 'carla', 'nadir', 'cellulare']);
      },
      async titolare(g, s) {
        if (!s.letto) return g.parla('titolare', 'Hi! This ficus drinks more than I do.');
        await g.parla('tu', 'Did you ask me for five gift cards?');
        await g.parla('titolare', 'Me? I’ve been here watering for a quarter of an hour. And I never ask for money by message.');
        await g.parla('titolare', 'Good thing you asked me. I’ll tell Nadir.'); g.fatto();
      },
      async carla(g, s) {
        if (!s.letto) return g.parla('carla', 'Your phone is vibrating, can you hear it?');
        await g.parla('carla', 'A secret with gift cards? He asks for that precisely so you don’t talk to me.'); g.stato('riservatezza', true); await g.parla('carla', 'The owner is in his office, I can see him from here. Go and ask him.'); g.compito('The owner is in his office, behind the glass.', ['titolare']);
      },
      async nadir(g, s) { await g.parla('nadir', s.letto ? 'A classic. If it looks like him, ask him in person: he’s in his office.' : 'All quiet here. For now.'); }
    }
  },
  {
    id: 'tecnico', ora: '11:10', titolo: 'The printer technician', consegna: 'Someone is at the door. They’re waiting at reception.', nuovi: ['tecnico'],
    fine: 'Nobody was expecting him and he did not get in. If he was a real technician, he’ll come back with an appointment.',
    prepara(g) { g.suona('campanello'); g.entraTecnico(); },
    tocca: {
      async tecnico(g, s) {
        if (!s.registrato) {
          await g.parla('tecnico', 'Good morning! I’m here for the printer. It’ll take two minutes.');
          const v = await g.scegli('tu', 'What do you tell him?', [['entra', 'Go ahead, it’s at the back on the left'], ['registra', 'Please sign in and wait here, I’ll ask who was expecting you'], ['accompagna', 'Come with me, I’ll take you there']]);
          if (v !== 'registra') { await g.scappaTecnico(); await g.sbaglio(v); g.entraTecnico(true); return; }
          s.registrato = true; g.stato('registrato', true); await g.parla('tecnico', 'Oh. All right, I’ll wait.'); g.compito('Find out whether anyone was expecting the technician.', ['nadir', 'carla', 'titolare']); return;
        }
        if (!s.saputo) return g.parla('tecnico', 'So, can I go in? I have other customers after you.');
        await g.parla('tecnico', 'Found anyone? It’s just a quick job, you know.');
        const v = await g.scegli('tu', 'Nobody was expecting him. What do you do?', [['accompagna', 'Take him in yourself, so you can keep an eye on him'], ['no', 'Tell him he can’t come in'], ['entra', 'Let him through, it’s only two minutes']]);
        if (v !== 'no') { await g.scappaTecnico(); await g.sbaglio(v); g.entraTecnico(true); return; }
        await g.parla('tu', 'I’m sorry, nobody was expecting you today. I can’t let you in.');
        await g.parla('tecnico', 'I see. I’ll call back.'); await g.esceTecnico(); g.fatto();
      },
      async nadir(g, s) { if (!s.registrato) return g.parla('nadir', 'Was that the door? I’m not expecting anyone.'); s.saputo = true; g.stato('saputo', true); await g.parla('nadir', 'A technician? I look after the printers, and I haven’t called anyone.'); g.compito('Nobody called him. Go back to reception.', ['tecnico']); },
      async carla(g, s) { await g.parla('carla', s.registrato ? 'Not me. Ask Nadir about the printers, he looks after them.' : 'Someone’s at the door, can you go?'); },
      async titolare(g, s) { await g.parla('titolare', s.registrato ? 'Not that I know of. The printers are Nadir’s.' : 'Was that the door?'); }
    }
  },
  {
    id: 'banca', ora: '12:02', titolo: 'The email that looks fake', consegna: 'There’s an email from the bank. After the morning you’ve had, you’re not convinced.', nuovi: ['pc'],
    fine: 'Nadir checked: it was real. Forwarding it took you half a minute, and the documents will arrive in time.',
    prepara(g) { g.schermo('tuo', 'posta'); g.suona('mail'); },
    tocca: {
      async pc(g) {
        for (;;) {
          const v = await g.posta(MAIL.banca, [['link_banca', 'Open the customer area'], ['cancella_banca', 'Delete'], ['ignora_banca', 'Leave it there'], ['inoltra', 'Forward to Nadir']]);
          if (v === 'inoltra') { await g.chiudi(); g.suona('mail'); await g.parla('nadir', 'I called the branch: it’s real. You did well to forward it, in June we ignored one.'); g.fatto(); return; }
          if (!v) return; await g.sbaglio(v);
        }
      },
      async nadir(g) { await g.parla('nadir', 'An email from the bank? Forward it to me from your computer, I’ll look at it now. And don’t delete it.'); },
      async carla(g) { await g.parla('carla', 'From the bank? In June we got a real one and ignored it for a week. Show it to Nadir.'); }
    }
  },
  {
    id: 'clic', ora: '14:35', titolo: 'You’ve already clicked', consegna: 'You typed your password on a fake page. Files are leaving your computer.', nuovi: ['pc', 'telefono', 'cavo', 'libero'], conto: 600,
    fine: '',
    prepara(g) { g.schermo('tuo', 'allarme'); g.allarme(true); },
    tocca: {
      async cavo(g, s) {
        if (s.rete) return g.parla('tu', 'The cable is already unplugged.');
        await g.staccaCavo(); s.rete = true; g.stato('rete', false); g.compito('Nothing is leaving any more, and the computer is still on. What now?', ['telefono', 'libero', 'pc', 'nadir']);
      },
      async pc(g, s) {
        const v = await g.posta(MAIL.fattura, [['mail_nadir', 'Write Nadir an email'], ['password_qui', 'Change the password'], ['cancella_clic', 'Delete the email'], ['spegni', 'Switch the computer off']]);
        if (!v) return; if (v === 'spegni') g.schermo('tuo', 'spento'); await g.sbaglio(v, 90); g.schermo('tuo', 'allarme');
      },
      async telefono(g, s) {
        if (s.nadir) return g.parla('nadir', 'I’m on my way. Change the password, but not from your computer.');
        await g.squilla('nadir');
        if (!s.rete) { await g.sbaglio('nadir_presto', 60); return; }
        await avvisa(g, s);
      },
      async nadir(g, s) { if (s.nadir) return g.parla('nadir', 'I’ll handle it. Change the password, but not from your computer.'); if (!s.rete) { await g.sbaglio('nadir_presto', 60); return; } await avvisa(g, s); },
      async libero(g, s) {
        const v = await g.accesso(); if (!v) return;
        if (!s.rete) { await g.sbaglio('password_presto', 90); return; }
        s.password = true; g.stato('password', true); g.suona('giusto');
        if (s.nadir) return finito(g); g.compito('Password changed. But Nadir still doesn’t know anything.', ['telefono', 'nadir']);
      },
      async carla(g) { await g.parla('carla', 'Did you pay for anything? No? Then don’t waste time with me: the network, and then Nadir.'); },
      async titolare(g) { await g.parla('titolare', 'It happens. Don’t apologise to me, go to Nadir.'); }
    }
  }
];

async function avvisa(g, s) {
  await g.parla('nadir', 'You clicked, you unplugged the cable and the computer is on. Perfect, so I can see what happened.');
  s.nadir = true; g.stato('nadir_avvisato', true); g.segnaNadir();
  if (s.password) return finito(g);
  await g.parla('nadir', 'Change the password right away, from another computer. And leave the email alone.'); g.compito('Change the password from another computer.', ['libero']);
}
async function finito(g) { await g.arrivaNadir(); await g.parla('nadir', 'I’d rather have ten false alarms than hear about a real one too late. You did well to call me right away.'); g.fatto(); }
