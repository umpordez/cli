import inquirer from 'inquirer';
import chalk from 'chalk';
import figlet from 'figlet';

// everything that has a beginning has an end
console.log(chalk.green(figlet.textSync('umpordez')));
console.log('');

function sample(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

async function getUser() {
    // try get from process.env
    // try get from json file
}

const user = await getUser();

if (user) {
    console.log(`Logged in as /${user.login} \o/`);
    console.log('');
}

const choices = {
    'I want to authenticate myself': async () => {
        await inquirer.prompt([
            {
                type: 'password',
                name: 'key',
                message: `So, please tell me... what's your key?`
            }
        ]);

        console.log('');
        console.log(chalk.green('Cool!! 😎 trying to login'));
        console.log(chalk.green('...'));
        console.log(chalk.green('You are in! /Deividy ;)'));
        console.log('');

        const opt = await inquirer.prompt([
            {
                type: 'rawlist',
                name: 'task',
                message: `What's next?`,
                choices: Object.keys(choices).slice(1)
            }
        ]);

        console.log('');
        console.log('You have choose:');
        console.log(chalk.cyan(opt.task));
        console.log('');

        await choices[opt.task]();
    },
    'I want to logout': () => {

    },
    'I want to leave': () => {
        console.log(chalk.green('So, my friend...'));
        console.log(chalk.green('farewell o/'));
    },
};

const welcomeMessages = [
    'hello, my young padawan',
    'how you doin?',
    'whats up?',
    'heeeey yooo'
];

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

process.exit(0);
