export function keepStdoutForTheProtocol(): void {
    console.log = console.error;
    console.info = console.error;
    console.debug = console.error;
}
