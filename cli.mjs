import inquirer from 'inquirer';
import chalk from 'chalk';
import figlet from 'figlet';

import fs from 'node:fs';

console.log(chalk.green(figlet.textSync('umpordez')));
console.log('');

function sample(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

async function saveUser(user) {
    await fs.promises.writeFile('_user.json', JSON.stringify(user));

}

async function getUser() {
    try {
        const data = await fs.promises.readFile('_user.json');
        return JSON.parse(data);
    } catch (ex) {
        console.error(ex);
    }
}

let user = await getUser();

if (user?.id) {
    console.log(`Logged in as /${user.login} \o/`);
    console.log('');
}

const API_URL = `http://localhost:9000/rest`;

async function tryAuthenticate(token) {
    const res = await fetch(API_URL, {
        headers: {
            Authorization: token
        }
    });

    return res.json();
}

function getChoices() {
    const choices = {
        'I want to authenticate myself': async () => {
            const res = await inquirer.prompt([
                {
                    type: 'password',
                    name: 'key',
                    message: `So, please tell me... what's your key?`
                }
            ]);

            await saveUser({ id: null, token: res.key });

            console.log('');
            console.log(chalk.green('Cool!! 😎 trying to login'));
            console.log(chalk.green('...'));

            const authUser = await tryAuthenticate(res.key);

            if (!authUser || !authUser.id) {
                console.error('OH NO, invalid credentials or something with your network dude');
                return promptMain();
            }

            await saveUser({ ...authUser, token: res.key });

            user = authUser;
            console.log(`Hello hello ${user.login}!!!`);

            return promptMain();
        },
        'I want to logout': async () => {
            await saveUser({});
            user = {};

            console.log(chalk.green('ciao'));
            return promptMain();
        },
        'I want to leave': () => {
            console.log(chalk.green('So, my friend...'));
            console.log(chalk.green('farewell o/'));
        },
    };

    if (user?.id) {
        delete choices['I want to authenticate myself'];
    } else {
        delete choices['I want to logout'];
    }

    return choices;
}


const welcomeMessages = [
    'hello, my young padawan',
    'how you doin?',
    'whats up?',
    'heeeey yooo'
];


async function promptMain() {
    const choices = getChoices();

    const option = await inquirer.prompt([
        {
            type: 'rawlist',
            name: 'task',
            message: `${sample(welcomeMessages)}\n  Please, choose one:`,
            choices: Object.keys(choices)
        }
    ]);


    console.log('');
    console.log('You have choose:');
    console.log(chalk.cyan(option.task));
    console.log('');

    await choices[option.task]();
}

await promptMain();
