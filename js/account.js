function showAuth(register = false) {
    openDialog(register ? '注册账号' : '登录校园食记', `<form class="record-form account-form">
        <label class="field">用户名<input name="username" autocomplete="username" minlength="2" maxlength="32" required placeholder="中文、字母、数字、下划线或短横线"></label>
        <label class="field">密码<input name="password" type="password" minlength="8" maxlength="128" required
            autocomplete="${register ? 'new-password' : 'current-password'}" placeholder="至少 8 位"></label>
        ${register ? '<label class="field">确认密码<input type="password" name="confirm" autocomplete="new-password" required></label>' : ''}
        <p class="form-error" role="alert"></p>
        <button type="submit" class="button button--accent">${register ? '注册并登录' : '登录'}</button>
        <button type="button" class="text-button" id="switch-auth">${register ? '已有账号，去登录' : '没有账号？立即注册'}</button>
    </form>`, document.activeElement);
    const form = dialog.querySelector('form');
    form.querySelector('#switch-auth').onclick = () => showAuth(!register);
    form.onsubmit = async event => {
        event.preventDefault();
        const submit = form.querySelector('[type=submit]');
        const error = form.querySelector('.form-error');
        const username = form.elements.username.value.trim();
        const password = form.elements.password.value;
        if (register && form.elements.confirm.value !== password) {
            error.textContent = '两次输入的密码不一致。';
            return;
        }
        submit.disabled = true;
        try {
            await writeApi(register ? 'auth/register' : 'auth/login', 'POST', { username, password });
            accountEvents?.postMessage('changed');
            location.reload();
        } catch (problem) {
            error.textContent = problem.message;
            submit.disabled = false;
        }
    };
}

async function logout(button) {
    button.disabled = true;
    try {
        await writeApi('auth/logout', 'POST');
        history.replaceState(null, '', location.pathname);
        accountEvents?.postMessage('changed');
        location.reload();
    } catch {
        announce('退出失败，请检查连接后重试。');
        button.disabled = false;
    }
}

function isGuest() {
    return !profile && location.protocol !== 'file:';
}
