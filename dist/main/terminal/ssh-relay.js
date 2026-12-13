export function createSshSession(manager, params, opts = {}) {
    const port = params.port ?? 22;
    const args = [
        '-o', 'StrictHostKeyChecking=accept-new',
        '-o', 'ServerAliveInterval=30',
        '-p', String(port),
    ];
    if (params.identityFile) {
        args.push('-i', params.identityFile);
    }
    args.push(`${params.user}@${params.host}`);
    if (params.command) {
        args.push(params.command);
    }
    const sshShell = process.platform === 'win32' ? 'ssh.exe' : 'ssh';
    return manager.create({
        ...opts,
        shell: sshShell,
        args,
        env: {
            ...opts.env,
            TERM: 'xterm-256color',
        },
    });
}
//# sourceMappingURL=ssh-relay.js.map