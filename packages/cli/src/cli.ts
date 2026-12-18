/** Entry point of `free-tex-packer-cli`. */
import { run } from './main';

process.exitCode = await run(process.argv.slice(2), {
    cwd: process.cwd(),
    out: (line) => process.stdout.write(`${line}\n`),
    err: (line) => process.stderr.write(`${line}\n`),
    color: process.stdout.isTTY === true && !process.env['NO_COLOR'],
});
