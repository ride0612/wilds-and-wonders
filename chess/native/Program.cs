using System;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.Text.RegularExpressions;
using System.Reflection;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("绝不认书 · 水浒卷")]
[assembly: AssemblyDescription("第一章 · 梁山夜渡")]
[assembly: AssemblyProduct("绝不认书")]
[assembly: AssemblyVersion("1.6.0.0")]

internal static class Program
{
    [STAThread]
    static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        var game = new WaterMargin(Array.IndexOf(args, "--smoke-test") >= 0);
        Application.Run(game);
        return game.ExitCode;
    }
}

internal sealed class WaterMargin : Form
{
    const string Origin = "https://shuihu.example/index.html";
    readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    readonly WebView2 browser = new WebView2();
    readonly bool test;
    readonly string diagnostic;
    bool full;
    bool reloading;
    bool testedLink;
    bool testedHost;
    Rectangle previousBounds;
    FormWindowState previousState;
    public int ExitCode { get; private set; }

    public WaterMargin(bool smoke)
    {
        test = smoke;
        ExitCode = smoke ? 2 : 0;
        Text = "绝不认书 · 水浒卷 · 梁山夜渡";
        StartPosition = FormStartPosition.CenterScreen;
        var area = Screen.PrimaryScreen.WorkingArea;
        int width = Math.Min(1536, Math.Min(area.Width - 32, (area.Height - 84) * 16 / 9));
        ClientSize = new Size(width, width * 9 / 16);
        MinimumSize = new Size(740, 450);
        BackColor = Color.FromArgb(6, 17, 29);
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        browser.DefaultBackgroundColor = BackColor;
        browser.Dock = DockStyle.Fill;
        Controls.Add(browser);
        if (test)
        {
            diagnostic = Path.Combine(root, "test-output");
            Directory.CreateDirectory(diagnostic);
            ShowInTaskbar = false;
            Opacity = 0;
            var timer = new System.Windows.Forms.Timer { Interval = 75000 };
            timer.Tick += delegate { timer.Stop(); Fail(new TimeoutException("启动检查超时")); };
            timer.Start();
        }
        Load += Initialize;
    }

    void Fail(Exception error)
    {
        ExitCode = 1;
        if (test) File.WriteAllText(Path.Combine(diagnostic, "error.txt"), error.ToString());
        else MessageBox.Show("未能打开《水浒卷》。请先完整解压，或用新版浏览器打开 game 文件夹里的 index.html。\n\n" + error.Message,
            Text, MessageBoxButtons.OK, MessageBoxIcon.Error);
        Close();
    }

    async void Initialize(object sender, EventArgs args)
    {
        try
        {
            var content = Path.Combine(root, "game");
            if (!File.Exists(Path.Combine(content, "index.html"))) throw new FileNotFoundException("缺少游戏文件。");
            var profile = test ? Path.Combine(diagnostic, Guid.NewGuid().ToString("N")) :
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "JueBuRenShu", "Shuihu", "WebView2");
            var env = await CoreWebView2Environment.CreateAsync(null, profile);
            await browser.EnsureCoreWebView2Async(env);
            var view = browser.CoreWebView2;
            view.SetVirtualHostNameToFolderMapping("shuihu.example", content, CoreWebView2HostResourceAccessKind.Deny);
            view.Settings.AreDefaultContextMenusEnabled = false;
            view.Settings.AreDevToolsEnabled = false;
            view.Settings.IsStatusBarEnabled = false;
            view.Settings.IsZoomControlEnabled = false;
            view.Settings.AreBrowserAcceleratorKeysEnabled = false;
            view.Settings.AreHostObjectsAllowed = false;
            view.NewWindowRequested += delegate(object s, CoreWebView2NewWindowRequestedEventArgs e) { e.Handled = true; };
            view.NavigationStarting += delegate(object s, CoreWebView2NavigationStartingEventArgs e) { e.Cancel = e.Uri != Origin; };
            view.WebMessageReceived += Message;
            await view.AddScriptToExecuteOnDocumentCreatedAsync("window.FOLIO_DESKTOP=true;");
            if (test)
            {
                await view.AddScriptToExecuteOnDocumentCreatedAsync(
                    "window.issues=[];addEventListener('error',e=>issues.push(e.message));addEventListener('unhandledrejection',e=>issues.push(String(e.reason)));");
                view.NavigationCompleted += Verify;
            }
            view.Navigate(Origin);
        }
        catch (Exception e) { Fail(e); }
    }

    void Toggle()
    {
        if (!full)
        {
            var area = Screen.FromControl(this).Bounds;
            previousState = WindowState;
            previousBounds = previousState == FormWindowState.Normal ? Bounds : RestoreBounds;
            WindowState = FormWindowState.Normal;
            FormBorderStyle = FormBorderStyle.None;
            Bounds = area;
        }
        else
        {
            FormBorderStyle = FormBorderStyle.Sizable;
            Bounds = previousBounds;
            WindowState = previousState;
        }
        full = !full;
        browser.CoreWebView2.PostWebMessageAsString(full ? "fullscreen" : "windowed");
        browser.Focus();
    }

    // Accept only literal, canonical invitations generated by the game.
    static bool PrivateAddress(string url)
    {
        var m = Regex.Match(url, @"\Ahttp://(localhost|[0-9.]{7,15}):([1-9][0-9]{0,4})/(?:#[0-9]{6})?\z");
        if (!m.Success || int.Parse(m.Groups[2].Value) > 65535) return false;
        var host = m.Groups[1].Value;
        if (host == "localhost" || host == "127.0.0.1") return true;
        var segments = host.Split('.');
        var octets = new byte[4];
        if (segments.Length != 4) return false;
        for (var i = 0; i < 4; i++)
            if (!byte.TryParse(segments[i], out octets[i]) || octets[i].ToString() != segments[i]) return false;
        return octets[0] == 10 || (octets[0] == 192 && octets[1] == 168)
            || (octets[0] == 172 && octets[1] >= 16 && octets[1] <= 31)
            || (octets[0] == 169 && octets[1] == 254 && octets[2] > 0 && octets[2] < 255);
    }

    void Message(object sender, CoreWebView2WebMessageReceivedEventArgs e)
    {
        if (e.Source != Origin) return;
        string message;
        try { message = e.TryGetWebMessageAsString(); } catch { return; }
        try
        {
            if (message == "fullscreen") Toggle();
            else if (message == "host-room")
            {
                string launcher = Path.Combine(root, "联机开房.cmd");
                if (!File.Exists(launcher)) throw new FileNotFoundException("缺少联机开房.cmd");
                if (test) { testedHost = true; return; }
                Process.Start(new ProcessStartInfo(launcher) { WorkingDirectory = root, UseShellExecute = true });
            }
            else if (message.StartsWith("lan:", StringComparison.Ordinal) && PrivateAddress(message.Substring(4)))
            {
                if (test) { testedLink = true; return; }
                Process.Start(new ProcessStartInfo(message.Substring(4)) { UseShellExecute = true });
            }
        }
        catch (Exception ex)
        {
            if (test) Fail(ex);
            else MessageBox.Show("无法打开好友房，请检查解压目录及浏览器。\n" + ex.Message, Text);
        }
    }


    async Task RunStep(string script, string capture)
    {
        var view = browser.CoreWebView2;
        var result = await view.ExecuteScriptAsync(
          "(()=>{const a=Folio.app, hit=(k)=>document.querySelector('[data-act=\"'+k+'\"]').click();try{" +
          script + ";return true;}catch(e){return String(e.stack||e)}})()");
        if (result != "true") throw new Exception(capture + " " + result);
        await Task.Delay(680);
        if (capture == null) return;
        using (var f = File.Create(Path.Combine(diagnostic, capture + ".png")))
            await view.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png, f);
    }

    async void Verify(object sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        try
        {
            if (!e.IsSuccess) throw new Exception(e.WebErrorStatus.ToString());
            var view = browser.CoreWebView2;
            await Task.Delay(1550);
            if (!reloading)
            {
                await RunStep("if(!a||issues.length)throw Error(issues);hit('mute')", "home");
                await RunStep("window.saves=JSON.stringify(localStorage);hit('exhibition');a.theatre.seek(2.40);if(!a.theatre.demo||a.board.tape.list.length!==18)throw Error('9v9')", "fire");
                await RunStep("const t=a.theatre;t.command('bout1');t.seek(7.55);t.follow('B8');if(t.tape.list.length!==6||t.lock.uid!=='B8')throw Error('3v3')", "duel");
                await RunStep("a.theatre.chooseScene('snow')", "snow");
                await RunStep("const t=a.theatre;if(a.board.weather!=='snow'||t.tape.time!==7.55||t.lock?.uid!=='B8')throw Error('scene or camera');t.close();if(a.game||a.board.tape||saves!==JSON.stringify(localStorage))throw Error('exhibition save')", null);
                await RunStep("a.pages.open('model',{id:'wolf',field:true,plate:'fire'})", "study");
                await RunStep("const g=a.pages.gallery;if(g.rig){if(g.study?.weather!=='fire'||g.study.mat.terrain.name!=='fire'||!g.rig.root.children[0].geometry.userData.carved)throw Error('study lighting')}else if(!document.querySelector('#model-holder .no-gpu'))throw Error('missing fallback');a.pages.close();if(saves!==JSON.stringify(localStorage))throw Error('gallery save')", null);
                await RunStep("hit('room');hit('room-host');document.getElementById('lanAddress').value='http://127.0.0.1:47637/#201010';hit('room-join')", "room");
                if (!testedLink || !testedHost || PrivateAddress("http://example.org:47637/") ||
                    PrivateAddress("http://127.0.0.1:1000/other") || PrivateAddress("http://10.1.2.3:99999/") ||
                    !PrivateAddress("http://172.31.44.1:1/#123456")) throw new Exception("好友房入口检查失败");
                await RunStep("hit('dismiss');hit('full')", null);
                if (!full) throw new Exception("全屏切换失败");
                await RunStep("hit('full');hit('story');hit('go')", "story");
                if (full) throw new Exception("还原窗口失败");
                await RunStep("hit('read-skip');hit('buy');hit('buy');hit('undo');if(a.p.board[3].star!==1)throw Error('undo');hit('buy');if(a.p.board[3].star!==2)throw Error('merge')", "prepare");
                await RunStep("hit('start')", null);
                await RunStep("hit('pause');if(!document.querySelector('.squad-bar'))throw Error('battle readout')", "battle");
                await RunStep("hit('watch-live');if(!a.theatre.active||!document.querySelector('#filmSeek').disabled)throw Error('watch');a.theatre.close()", null);
                await RunStep("hit('skip')", "report");
                await RunStep("window.snapshot=JSON.stringify(a.game);hit('replay');hit('review-mark');if(!a.paused||!a.review||!document.querySelector('#replaySeek'))throw Error('replay')", "replay");
                await RunStep("hit('watch-live');if(!a.theatre.active||document.querySelector('#filmSeek').disabled)throw Error('review watch');a.theatre.close()", null);
                await RunStep("hit('skip');if(snapshot!==JSON.stringify(a.game))throw Error('settlement changed')", null);
                var check = await view.ExecuteScriptAsync("({phase:Folio.app.game.phase,gl:!!Folio.app.board.active3D(),errors:issues})");
                File.WriteAllText(Path.Combine(diagnostic, "battle.json"), check);
                if (!check.Contains("\"phase\":\"result\"") || !check.Contains("\"errors\":[]")) throw new Exception(check);
                reloading = true;
                view.Reload();
            }
            else
            {
                await RunStep("hit('story');if(a.game.phase!=='result')throw Error(a.game.phase);hit('next');hit('home');hit('solo');hit('go')", "tournament");
                var data = await view.ExecuteScriptAsync(
                  "({passed:Folio.app.game.players.length===8&&Folio.app.game.phase==='prepare'&&!!Folio.app.slots.story&&!issues.length,issues})");
                File.WriteAllText(Path.Combine(diagnostic, "result.json"), data);
                if (!data.Contains("\"passed\":true")) throw new Exception(data);
                ExitCode = 0;
                Close();
            }
        }
        catch (Exception error) { Fail(error); }
    }
}
