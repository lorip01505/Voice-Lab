using System;
using System.Drawing;
using System.IO;
using System.Reflection;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;

[assembly: AssemblyTitle("Voice-Lab")]
[assembly: AssemblyCompany("LS-lab")]
[assembly: AssemblyProduct("Voice-Lab")]
[assembly: AssemblyVersion("0.6.0.2")]
[assembly: AssemblyInformationalVersion("0.6.0-beta.2")]

internal sealed class VoiceLab : Form
{
    // Origine riservata: nessun server. La risposta viene dalla risorsa EXE.
    private const string Home = "https://voice-lab.invalid/";
    private readonly WebView2 view = new WebView2();
    private readonly bool smoke;
    private bool closing;
    private bool asking;
    private int outcome = 1;

    [STAThread]
    private static int Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using (VoiceLab app = new VoiceLab(args.Length == 1 && args[0] == "--test"))
        {
            Application.Run(app);
            return app.outcome;
        }
    }

    private VoiceLab(bool test)
    {
        smoke = test;
        Text = "Voice-Lab 0.6 beta 2  |  LS-lab";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition = FormStartPosition.CenterScreen;
        Size area = Screen.FromPoint(Cursor.Position).WorkingArea.Size;
        Size = new Size(Math.Min(1360, area.Width), Math.Min(960, area.Height));
        MinimumSize = new Size(540, 480);
        view.Dock = DockStyle.Fill;
        Controls.Add(view);
        Shown += Initialize;
        FormClosing += CheckClose;
    }

    private async void Initialize(object sender, EventArgs e)
    {
        try
        {
            string profile = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),
                "LS-lab", "Voice-Lab", "WebView2");
            if (smoke) profile = Path.Combine(Application.StartupPath, "..", "..", "build", "test-profile");
            var env = await CoreWebView2Environment.CreateAsync(null, Path.GetFullPath(profile));
            await view.EnsureCoreWebView2Async(env);
            var core = view.CoreWebView2;
            core.Settings.AreHostObjectsAllowed = false;
            core.Settings.IsWebMessageEnabled = false;
            core.Settings.IsStatusBarEnabled = false;
            core.Settings.IsPasswordAutosaveEnabled = false;
            core.Settings.IsGeneralAutofillEnabled = false;
            core.Settings.AreDefaultContextMenusEnabled = false;
            core.Settings.IsSwipeNavigationEnabled = false;
            core.Settings.AreBrowserAcceleratorKeysEnabled = false;
            core.Settings.AreDevToolsEnabled = false;
            view.AllowExternalDrop = false;
            // Consenti soltanto le pagine ufficiali, su gesto esplicito, nel browser di sistema.
            core.NewWindowRequested += (s, a) => {
                a.Handled = true;
                if (!a.IsUserInitiated || smoke) return;
                if (a.Uri != "https://physionet.org/content/voiced/1.0.0/" &&
                    a.Uri != "https://physionet.org/content/voiced/view-license/1.0.0/") return;
                string destination = a.Uri;
                BeginInvoke(new Action(() => {
                    try {
                        System.Diagnostics.Process.Start(new System.Diagnostics.ProcessStartInfo(destination) {
                            UseShellExecute = true
                        });
                    } catch {
                        MessageBox.Show(this, "Apri nel browser: " + destination, Text);
                    }
                }));
            };
            core.NavigationStarting += (s, a) => {
                if (a.Uri.Split('#')[0] != Home) a.Cancel = true;
            };
            core.AddWebResourceRequestedFilter("*", CoreWebView2WebResourceContext.All);
            core.WebResourceRequested += (s, a) => {
                string url = a.Request.Uri;
                if (url.Split('#')[0] == Home)
                {
                    Stream html = Assembly.GetExecutingAssembly().GetManifestResourceStream("interface.html");
                    a.Response = env.CreateWebResourceResponse(html, 200, "OK",
                        "Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nX-Content-Type-Options: nosniff");
                }
                else if (url.StartsWith("http:") || url.StartsWith("https:"))
                {
                    a.Response = env.CreateWebResourceResponse(null, 403, "Local only", "");
                }
            };
            core.PermissionRequested += (s, a) => {
                a.SavesInProfile = false;
                bool allow = !smoke && a.PermissionKind == CoreWebView2PermissionKind.Microphone &&
                    a.Uri.TrimEnd('/') == Home.TrimEnd('/');
                if (allow)
                {
                    var deferral = a.GetDeferral();
                    BeginInvoke(new Action(() => {
                        try
                        {
                            DialogResult answer = MessageBox.Show(this, "Consentire a Voice-Lab l'uso del microfono per questa prova?",
                                Text, MessageBoxButtons.YesNo, MessageBoxIcon.Question, MessageBoxDefaultButton.Button2);
                            a.State = answer == DialogResult.Yes ? CoreWebView2PermissionState.Allow : CoreWebView2PermissionState.Deny;
                        }
                        finally { deferral.Complete(); }
                    }));
                }
                else a.State = CoreWebView2PermissionState.Deny;
            };
            if (smoke) core.NavigationCompleted += CheckStartup;
            core.Navigate(Home);
        }
        catch (Exception error)
        {
            if (!smoke) MessageBox.Show(this, "Avvio non riuscito. Verifica che il runtime Microsoft Edge WebView2 sia installato e che tutte le librerie siano accanto all'app.\n" + error.Message, Text);
            closing = true;
            Close();
        }
    }

    private async void CheckStartup(object sender, CoreWebView2NavigationCompletedEventArgs e)
    {
        view.CoreWebView2.NavigationCompleted -= CheckStartup;
        outcome = 2;
        try
        {
            if (!e.IsSuccess) return;
            for (int i = 0; i < 60; i++)
            {
                await System.Threading.Tasks.Task.Delay(150);
                var ok = await view.ExecuteScriptAsync(@"!!(isSecureContext && navigator.mediaDevices &&
                    document.querySelector('.intro') && document.querySelector('.sv-canvas')?.width > 400 &&
                    document.querySelector('.sv-guide')?.textContent.length > 30)");
                if (ok != "true") continue;
                outcome = 3;
                await view.ExecuteScriptAsync("location.hash = 'esercizi/arco'");
                await System.Threading.Tasks.Task.Delay(350);
                await view.ExecuteScriptAsync("Array.from(document.querySelectorAll('button')).find(b=>b.textContent.includes('Simula'))?.click()");
                await System.Threading.Tasks.Task.Delay(1500);
                if (await view.ExecuteScriptAsync("!!document.querySelector('.take .metrics')") == "true") outcome = 0;
                break;
            }
        }
        catch { outcome = 4; }
        finally { closing = true; Close(); }
    }

    private async void CheckClose(object sender, FormClosingEventArgs e)
    {
        if (closing || smoke || view.CoreWebView2 == null) return;
        e.Cancel = true;
        if (asking) return;
        asking = true;
        bool unsaved = true;
        try { unsaved = await view.ExecuteScriptAsync("document.body.dataset.pending === 'yes'") != "false"; }
        catch { /* Se il controllo fallisce chiedere sempre conferma. */ }
        asking = false;
        if (unsaved && MessageBox.Show(this, "Ci sono dati non salvati. Chiudere e scartarli?", Text,
            MessageBoxButtons.YesNo, MessageBoxIcon.Warning, MessageBoxDefaultButton.Button2) != DialogResult.Yes) return;
        closing = true;
        outcome = 0;
        BeginInvoke(new Action(Close));
    }
}
