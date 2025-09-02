const mineflayer = require('mineflayer')
const axios = require('axios')
const { createCanvas } = require('canvas')
const fs = require('fs')
const FormData = require('form-data')

const WEBHOOK_URL = 'https://discord.com/api/webhooks/'

const WEBHOOK_CHAT = 'https://discord.com/api/webhooks/'

// const serverHost = ''
const serverHost = 'localhost'

const CAPTCHA_API_KEY = ''; 

const translations = JSON.parse(fs.readFileSync('./en_us.json', 'utf-8'));

const accounts = [
  { username: '', password: '', intervalID : null },  
  { username: '', password: '', intervalID : null },
  { username: '', password: '', intervalID : null },
  { username: '', password: '', intervalID : null },
  { username: '', password: '', intervalID : null }, 
  { username: '', password: '', intervalID : null },

 
]

let TAB_INTERVAL_ID = null

accounts.forEach((acc, index) => {
  setTimeout(() => {
    createBot(acc)
  }, index * 20000)
})

function createBot({ username, password, intervalID }) {
  const bot = mineflayer.createBot({
    host: serverHost,
    port: 25565,
    username,
    version: '1.20.1',
  })
  let hasConnected = false;

  bot._client.on('raw', (buffer, metadata) => {
    if (metadata.name == 'map') {
      console.log('Пришел пакет о карте')
      const mapData = buffer;
      
      const width = 128;
      const height = 128;
      
      const canvas = createCanvas(width, height);
      const ctx = canvas.getContext('2d');
      
      const imageData = ctx.createImageData(width, height);
      
      for (let i = 0; i < mapData.length; i++) {
        const color = mapData[i];
        const rgba = getColorFromMapColor(color);
        
        imageData.data[i * 4] = rgba.r;     // R
        imageData.data[i * 4 + 1] = rgba.g; // G
        imageData.data[i * 4 + 2] = rgba.b; // B
        imageData.data[i * 4 + 3] = 255;    // A (непрозрачность)
      }
      
      ctx.putImageData(imageData, 0, 0);
      const tempFilePath = `./temp_map_${username}.png`;
      const out = fs.createWriteStream(tempFilePath);
      const stream = canvas.createPNGStream();
      stream.pipe(out);
      
      ///TO DISCORD
      // out.on('finish', () => {
      //   sendImageToDiscord(tempFilePath, username)
      //     .then(() => {
      //       console.log(`[${username}] Изображение карты отправлено в Discord`);
      //       fs.unlink(tempFilePath, (err) => {
      //         if (err) console.error(`[${username}] Ошибка удаления временного файла:`, err);
      //       });
      //     })
      //     .catch(err => {
      //       console.error(`[${username}] Ошибка при отправке изображения:`, err);
      //     });
      // });

      ///AUTOMATIC
      out.on('finish', async () => {
        try {
          const imageBuffer = fs.readFileSync(tempFilePath);
          const base64Image = imageBuffer.toString('base64');
          
          const captchaId = await sendToRuCaptcha(base64Image);
          console.log(`[${username}] Капча отправлена в RuCaptcha, ID: ${captchaId}`);
          
          const answer = await getCaptchaAnswer(captchaId);
          console.log(`[${username}] Получен ответ от RuCaptcha: ${answer}`);
          
          bot.chat(answer);
          
          fs.unlink(tempFilePath, (err) => {
            if (err) console.error(`[${username}] Ошибка удаления временного файла:`, err);
          });
        } catch (err) {
          console.error(`[${username}] Ошибка обработки капчи:`, err);
        }
      });
    }

    if(username == 'Love_turtles') {
      if (metadata.name === 'player_chat') {      
        const parsed = bot._client.deserializer.parsePacketBuffer(buffer, metadata);
          const data = parsed.data.params;
          const nickname = data.networkName 
            ? JSON.parse(data.networkName).text 
            : 'Unknown';
          const message = data.plainMessage || 
          JSON.parse(data.unsignedChatContent).extra[2].text;
          console.log(`<${nickname}>: ${message}`); 
          sendTextToDiscord(`${nickname}: ${message}`);       
      }

      if (metadata.name === 'system_chat') {
        const parsed = bot._client.deserializer.parsePacketBuffer(buffer, metadata);
        const content = parsed.data.params.content;
        if(!content.contains('sleep.players_sleeping')){
          try {
            const json = typeof content === 'string' ? JSON.parse(content) : content;
            const message = parseSystemMessage(json);
            console.log(message);
            sendTextToDiscord(`**${message}**`)

          } catch (err) {
            console.error('Ошибка парсинга system_chat:', err);
          } 
        }
             
      }
    }

  });

  bot.once('login', async () => {
    console.log(`[${username}] Зашёл на сервер.`)
    intervalID = setInterval(() => {
      const filter = e => (e.type === 'hostile' || e.type === 'mob') && e.position.distanceTo(bot.entity.position) < 5 && e.displayName !== 'Armor Stand'
      const entity = bot.nearestEntity(filter)
      if (entity) {
        bot.attack(entity)
      }
    }, 780)
    
    if(username == 'Love_turtles'){
      TAB_INTERVAL_ID = setInterval(() =>{
        const currentPlayers = Object.keys(bot.players);
        let msg = "**Игроки онлайн (" + currentPlayers.length + "):**\n •\t";
        msg += currentPlayers.join(",\n •\t");
        sendTextToDiscord(msg)
      }, 1800000)
    }
  })

  bot.on('message', async (message) => {
    const msg = message.toString()
    ///REMOVE THIS IF AUTOMATIC 
    // if (msg.toLowerCase().includes('капч') || msg.toLowerCase().includes('captcha')) {
    //   answer = await askForCaptchaInput()
    //   bot.chat(answer)
    // }

    //bot joined, let create new one
    // if (msg === `${username} joined the game`){
    //   if (!hasConnected && onConnected) {

    //   }
    // }

    if (msg.includes('tartaletka')) {
      console.log(`[${username}] Попросили выйти, выхожу..`) 
      bot.quit();     
    }
    
    if (msg.toLowerCase().includes('парол') || msg.toLowerCase().includes('password')) {
      console.log(`[${username}] Ввожу пароль`)
      setTimeout(() => {
        bot.chat(`/login ${password}`)
      }, 1000);
    }
      
  })

  bot.on('end', () => {
    console.log(`[${username}] Отключился. Переподключение через 10 секунд...`)

    //clear old interval for tab
    if (username === 'Love_turtles' && TAB_INTERVAL_ID) {
      clearInterval(TAB_INTERVAL_ID);
      TAB_INTERVAL_ID = null;
    }
    //clear old interval for killaura
    if (intervalID) {
      clearInterval(intervalID);
      intervalID = null;
    }
    if (bot._client && bot._client.socket) {
      bot._client.socket.end();
    }
    setTimeout(() => createBot({ username, password, intervalID }), 10000)
  })

  bot.on('kicked', (reason) => {
    console.log(`[${username}] Кикнут:`, reason)
  })

  bot.on('error', (err) => {
    console.log(`[${username}] Ошибка:`, err)
    // if (!hasConnected && onConnected) {
    //   onConnected(); // Продолжаем, даже если бот не смог зайти (иначе очередь зависнет)
    // }
  })
}


function askForCaptchaInput() {
  return new Promise((resolve) => {
    console.log('Введите капчу с карты:');
    process.stdin.once('data', (data) => {
      const captcha = data.toString().trim();
      resolve(captcha);
    });
  });
}

function getColorFromMapColor(color) {
  const colors = [
    { r: 255, g: 255, b: 255, a: 255 }, // 0 - Прозрачный, будет белым.
    { r: 127, g: 178, b: 56, a: 255 },  // 1
    { r: 247, g: 233, b: 163, a: 255 }, // 2
    { r: 199, g: 199, b: 199, a: 255 }, // 3
    { r: 255, g: 0, b: 0, a: 255 },     // 4
    { r: 160, g: 160, b: 255, a: 255 }, // 5
    { r: 167, g: 167, b: 167, a: 255 }, // 6
    { r: 0, g: 124, b: 0, a: 255 },     // 7
    { r: 255, g: 255, b: 255, a: 255 }, // 8
    { r: 164, g: 168, b: 184, a: 255 }, // 9
    { r: 151, g: 109, b: 77, a: 255 },  // 10
    { r: 112, g: 112, b: 112, a: 255 }, // 11
    { r: 64, g: 64, b: 255, a: 255 },   // 12
    { r: 143, g: 119, b: 72, a: 255 },  // 13
    { r: 255, g: 252, b: 245, a: 255 }, // 14
    { r: 216, g: 127, b: 51, a: 255 },  // 15
    { r: 178, g: 76, b: 216, a: 255 },  // 16
    { r: 102, g: 153, b: 216, a: 255 }, // 17
    { r: 229, g: 229, b: 51, a: 255 },  // 18
    { r: 127, g: 204, b: 25, a: 255 },  // 19
    { r: 242, g: 127, b: 165, a: 255 }, // 20
    { r: 76, g: 76, b: 76, a: 255 },    // 21
    { r: 153, g: 153, b: 153, a: 255 }, // 22
    { r: 76, g: 127, b: 153, a: 255 },  // 23
    { r: 127, g: 63, b: 178, a: 255 },  // 24
    { r: 51, g: 76, b: 178, a: 255 },   // 25
    { r: 102, g: 76, b: 51, a: 255 },   // 26
    { r: 102, g: 127, b: 51, a: 255 },  // 27
    { r: 153, g: 51, b: 51, a: 255 },   // 28
    { r: 25, g: 25, b: 25, a: 255 },    // 29
    { r: 250, g: 238, b: 77, a: 255 },  // 30
    { r: 92, g: 219, b: 213, a: 255 },  // 31
    { r: 74, g: 128, b: 255, a: 255 },  // 32
    { r: 0, g: 217, b: 58, a: 255 },    // 33
    { r: 129, g: 86, b: 49, a: 255 },   // 34
    { r: 112, g: 2, b: 0, a: 255 },     // 35
    { r: 209, g: 177, b: 161, a: 255 }, // 36
    { r: 159, g: 82, b: 36, a: 255 },   // 37
    { r: 149, g: 87, b: 108, a: 255 },  // 38
    { r: 112, g: 108, b: 138, a: 255 }, // 39
    { r: 186, g: 133, b: 36, a: 255 },  // 40
    { r: 103, g: 117, b: 53, a: 255 },  // 41
    { r: 160, g: 77, b: 78, a: 255 },   // 42
    { r: 57, g: 41, b: 35, a: 255 },    // 43
    { r: 135, g: 107, b: 98, a: 255 },  // 44
    { r: 87, g: 92, b: 92, a: 255 },    // 45
    { r: 122, g: 73, b: 88, a: 255 },   // 46
    { r: 76, g: 62, b: 92, a: 255 },    // 47
    { r: 76, g: 50, b: 35, a: 255 },    // 48
    { r: 76, g: 82, b: 42, a: 255 },    // 49
    { r: 142, g: 60, b: 46, a: 255 },   // 50
    { r: 37, g: 22, b: 16, a: 255 },    // 51
    { r: 189, g: 48, b: 49, a: 255 },   // 52
    { r: 148, g: 63, b: 97, a: 255 },   // 53
    { r: 92, g: 25, b: 29, a: 255 },    // 54
    { r: 22, g: 126, b: 134, a: 255 },  // 55
    { r: 58, g: 142, b: 140, a: 255 },  // 56
    { r: 86, g: 44, b: 62, a: 255 },    // 57
    { r: 20, g: 180, b: 133, a: 255 },  // 58
    { r: 100, g: 100, b: 100, a: 255 }, // 59
    { r: 216, g: 175, b: 147, a: 255 }, // 60
    { r: 127, g: 167, b: 150, a: 255 }  // 61
  ];
  
  return colors[color] || { r: 0, g: 0, b: 0, a: 255 };
}

function parseSystemMessage(json) {
  if (json.translate) {
    const key = json.translate;
    const args = json.with || [];

    const playerName = args[0]?.text || 'Игрок';

    switch (true) {
      case key === 'multiplayer.player.joined':
        return `${playerName} joined the game`;
      case key === 'multiplayer.player.left':
        return `${playerName} left the game`;

      case key.startsWith('chat.type.advancement'):
        const advancementData = args[1]?.with?.[0]?.hoverEvent?.contents;
        const advancementKey = advancementData.extra[1].translate;
        const advancementName = advancementKey.replace('.description', '.title')
        const advancement = translations[advancementName];
        return `${playerName} получил достижение: ${advancement}`;

      case key.startsWith('death'):
        let message = translations[key]
        let deathArgs = args.map(arg => arg.text || arg.translate || '');

        for (let i = 0; i < deathArgs.length; i++) {
            const placeholder = `%${i+1}$s`;
            if(deathArgs[i].startsWith('entity.minecraft')){
              deathArgs[i] = translations[deathArgs[i]]
            }
            message = message.replace(placeholder, deathArgs[i]);
        }
        return message;
      default:
        return `[${key}] ${playerName}: ${args.slice(1).map(arg => arg.text || arg.translate).join(' ')}`;
    }
  }
  if (json.extra) {
    return json.extra.map(part => part.text).join('');
  }
  if (json.text) {
    return json.text;
  }
  return JSON.stringify(json, null, 2);
}

async function sendImageToDiscord(filePath, username) {
  const form = new FormData();
  form.append('file', fs.createReadStream(filePath));
  form.append('content', `Капча для аккаунта ${username}`);

  try {
    const response = await axios.post(WEBHOOK_URL, form, {
      headers: {
        ...form.getHeaders(),
      },
    });
    return response.data;
  } catch (error) {
    throw new Error(`Ошибка при отправке в Discord: ${error.message}`);
  }
}

async function sendTextToDiscord(msg) {
  const form = new FormData();
  form.append('content', msg);
  try {
    const response = await axios.post(WEBHOOK_CHAT, form, {
      headers: {
        ...form.getHeaders(),
      },
    });
    return response.data;
  } catch (error) {
    throw new Error(`Ошибка при отправке в Discord: ${error.message}`);
  }
}

async function sendToRuCaptcha(base64Image) {
  const response = await axios.post('https://api.2captcha.com/createTask', {
    clientKey: CAPTCHA_API_KEY,
    task: {
      type: 'ImageToTextTask',
      body: base64Image,
      phrase: false,
      case: true,
      numeric: 0,
      math: false,
      minLength: 3,
      maxLength: 3,
    },
    languagePool: 'en'
  });

  if (response.data.errorId !== 0 || !response.data.taskId) {
    throw new Error(`Ошибка 2Captcha: ${response.data.errorDescription || 'Неизвестная ошибка'}`);
  }

  return response.data.taskId;
}

async function getCaptchaAnswer(taskId, retries = 30, interval = 5000) {
  for (let i = 0; i < retries; i++) {
    try {
      const response = await axios.post('https://api.2captcha.com/getTaskResult', {
        clientKey: CAPTCHA_API_KEY,
        taskId: taskId
      });

      if (response.data.status === 'ready') {
        return response.data.solution.text;
      } else if (response.data.status === 'processing') {
        await new Promise(resolve => setTimeout(resolve, interval));
      } else {
        throw new Error(`Ошибка 2Captcha: ${response.data.errorDescription || 'Неизвестная ошибка'}`);
      }
    } catch (err) {
      throw err;
    }
  }

  throw new Error('Превышено время ожидания ответа от 2Captcha');
}