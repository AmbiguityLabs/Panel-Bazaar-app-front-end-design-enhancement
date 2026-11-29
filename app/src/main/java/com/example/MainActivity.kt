package com.example

import android.annotation.SuppressLint
import android.content.ActivityNotFoundException
import android.content.Context
import android.content.Intent
import android.content.res.AssetManager
import android.net.Uri
import android.os.Bundle
import android.webkit.CookieManager
import android.webkit.ValueCallback
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.activity.ComponentActivity
import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.imePadding
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.statusBarsPadding
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Home
import androidx.compose.material.icons.rounded.Public
import androidx.compose.material.icons.rounded.Refresh
import androidx.compose.material.icons.rounded.Settings
import androidx.compose.material.icons.rounded.Storage
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.saveable.rememberSaveable
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.painterResource
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.viewinterop.AndroidView
import com.example.ui.theme.PanelBazaarTheme
import java.io.ByteArrayInputStream
import java.io.IOException
import org.json.JSONObject

private const val BUNDLED_HOST = "appassets.androidplatform.net"
private const val BUNDLED_ORIGIN = "https://$BUNDLED_HOST"
private const val DEFAULT_SUPABASE_URL = "https://wwtsltimoaqgmbvsfbfv.supabase.co"
private const val PREFS_NAME = "panel_bazaar_host"
private const val KEY_MODE = "mode"
private const val KEY_SUPABASE_URL = "supabase_url"
private const val KEY_SUPABASE_ANON_KEY = "supabase_anon_key"
private const val KEY_LIVE_URL = "live_url"

enum class HostMode(val prefValue: String) {
  BUNDLED("bundled"),
  LIVE("live");

  companion object {
    fun fromPref(value: String?): HostMode =
      entries.firstOrNull { it.prefValue == value } ?: BUNDLED
  }
}

data class HostConfig(
  val mode: HostMode = HostMode.BUNDLED,
  val supabaseUrl: String = "",
  val supabaseAnonKey: String = "",
  val liveUrl: String = "",
) {
  val isConfigured: Boolean
    get() =
      when (mode) {
        HostMode.BUNDLED -> isValidHttpsUrl(supabaseUrl) && supabaseAnonKey.trim().isNotEmpty()
        HostMode.LIVE -> isValidHttpsUrl(liveUrl)
      }

  fun origin(): String =
    when (mode) {
      HostMode.BUNDLED -> BUNDLED_ORIGIN
      HostMode.LIVE -> liveUrl.trim().removeSuffix("/")
    }

  fun buildEntryUrl(path: String): String {
    val cleanPath = if (path.startsWith("/")) path else "/$path"
    return origin() + cleanPath
  }
}

private fun isValidHttpsUrl(raw: String): Boolean {
  val trimmed = raw.trim()
  if (!trimmed.startsWith("https://", ignoreCase = true)) return false
  val parsed = Uri.parse(trimmed)
  return !parsed.host.isNullOrBlank() && !trimmed.contains(" ")
}

private fun buildConfigDefaultUrl(): String = DEFAULT_SUPABASE_URL

private fun buildConfigDefaultKey(): String =
  BuildConfig.SUPABASE_ANON_KEY.trim()
    .takeIf { it.isNotEmpty() && !it.startsWith("MY_") }
    .orEmpty()

private object HostPreferences {
  fun load(context: Context): HostConfig {
    val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
    val storedUrl = prefs.getString(KEY_SUPABASE_URL, "").orEmpty()
    val storedKey = prefs.getString(KEY_SUPABASE_ANON_KEY, "").orEmpty()
    return HostConfig(
      mode = HostMode.fromPref(prefs.getString(KEY_MODE, HostMode.BUNDLED.prefValue)),
      supabaseUrl = storedUrl.ifBlank { buildConfigDefaultUrl() },
      supabaseAnonKey = storedKey.ifBlank { buildConfigDefaultKey() },
      liveUrl = prefs.getString(KEY_LIVE_URL, "").orEmpty(),
    )
  }

  fun save(context: Context, config: HostConfig) {
    context
      .getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
      .edit()
      .putString(KEY_MODE, config.mode.prefValue)
      .putString(KEY_SUPABASE_URL, config.supabaseUrl.trim().removeSuffix("/"))
      .putString(KEY_SUPABASE_ANON_KEY, config.supabaseAnonKey.trim())
      .putString(KEY_LIVE_URL, config.liveUrl.trim().removeSuffix("/"))
      .apply()
  }
}

class MainActivity : ComponentActivity() {
  override fun onCreate(savedInstanceState: Bundle?) {
    super.onCreate(savedInstanceState)
    enableEdgeToEdge()
    setContent {
      PanelBazaarTheme {
        PanelBazaarHostApp()
      }
    }
  }
}

@Composable
private fun PanelBazaarHostApp() {
  val context = LocalContext.current
  var savedConfig by remember { mutableStateOf(HostPreferences.load(context)) }
  var showSetup by rememberSaveable { mutableStateOf(!savedConfig.isConfigured) }
  var targetPath by rememberSaveable { mutableStateOf("/") }
  var launchNonce by rememberSaveable { mutableIntStateOf(0) }

  Surface(
    modifier = Modifier.fillMaxSize(),
    color = MaterialTheme.colorScheme.background,
  ) {
    if (showSetup || !savedConfig.isConfigured) {
      BackHandler(enabled = savedConfig.isConfigured) {
        showSetup = false
      }
      ConnectionSetupScreen(
        initialConfig = savedConfig,
        canCancel = savedConfig.isConfigured,
        onCancel = { showSetup = false },
        onSaveAndLaunch = { newConfig, destinationPath ->
          HostPreferences.save(context, newConfig)
          savedConfig = newConfig
          targetPath = destinationPath
          launchNonce += 1
          showSetup = false
        },
      )
    } else {
      WebHostScreen(
        config = savedConfig,
        entryPath = targetPath,
        launchNonce = launchNonce,
        onOpenSetup = { showSetup = true },
      )
    }
  }
}

@Composable
private fun ConnectionSetupScreen(
  initialConfig: HostConfig,
  canCancel: Boolean,
  onCancel: () -> Unit,
  onSaveAndLaunch: (HostConfig, String) -> Unit,
) {
  var selectedMode by remember(initialConfig) { mutableStateOf(initialConfig.mode) }
  var supabaseUrl by remember(initialConfig) { mutableStateOf(initialConfig.supabaseUrl) }
  var supabaseAnonKey by remember(initialConfig) { mutableStateOf(initialConfig.supabaseAnonKey) }
  var liveUrl by remember(initialConfig) { mutableStateOf(initialConfig.liveUrl) }
  var showKey by remember { mutableStateOf(false) }
  var validationError by remember { mutableStateOf<String?>(null) }

  val invalidSupabaseMsg = stringResource(R.string.error_invalid_supabase)
  val invalidLiveUrlMsg = stringResource(R.string.error_invalid_live_url)

  fun submit(destinationPath: String) {
    val candidate =
      HostConfig(
        mode = selectedMode,
        supabaseUrl = supabaseUrl.trim().removeSuffix("/"),
        supabaseAnonKey = supabaseAnonKey.trim(),
        liveUrl = liveUrl.trim().removeSuffix("/"),
      )
    if (!candidate.isConfigured) {
      validationError =
        if (selectedMode == HostMode.BUNDLED) invalidSupabaseMsg else invalidLiveUrlMsg
      return
    }
    validationError = null
    onSaveAndLaunch(candidate, destinationPath)
  }

  Box(
    modifier =
      Modifier
        .fillMaxSize()
        .safeDrawingPadding()
        .padding(horizontal = 20.dp, vertical = 16.dp),
    contentAlignment = Alignment.TopCenter,
  ) {
    Column(
      modifier =
        Modifier
          .widthIn(max = 560.dp)
          .fillMaxWidth()
          .verticalScroll(rememberScrollState()),
      verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(14.dp),
      ) {
        Image(
          painter = painterResource(R.drawable.ic_launcher_art),
          contentDescription = stringResource(R.string.app_name),
          modifier =
            Modifier
              .size(56.dp)
              .clip(RoundedCornerShape(16.dp)),
        )
        Column(modifier = Modifier.weight(1f)) {
          Text(
            text = stringResource(R.string.setup_title),
            style = MaterialTheme.typography.headlineSmall,
            fontWeight = FontWeight.Bold,
          )
          Text(
            text = stringResource(R.string.setup_subtitle),
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )
        }
      }

      SingleChoiceSegmentedButtonRow(
        modifier = Modifier.fillMaxWidth(),
      ) {
        SegmentedButton(
          selected = selectedMode == HostMode.BUNDLED,
          onClick = {
            selectedMode = HostMode.BUNDLED
            validationError = null
          },
          shape = SegmentedButtonDefaults.itemShape(index = 0, count = 2),
          icon = {
            Icon(
              imageVector = Icons.Rounded.Storage,
              contentDescription = null,
              modifier = Modifier.size(18.dp),
            )
          },
          modifier = Modifier.testTag("mode_bundled_button"),
        ) {
          Text(stringResource(R.string.mode_bundled), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
        SegmentedButton(
          selected = selectedMode == HostMode.LIVE,
          onClick = {
            selectedMode = HostMode.LIVE
            validationError = null
          },
          shape = SegmentedButtonDefaults.itemShape(index = 1, count = 2),
          icon = {
            Icon(
              imageVector = Icons.Rounded.Public,
              contentDescription = null,
              modifier = Modifier.size(18.dp),
            )
          },
          modifier = Modifier.testTag("mode_live_button"),
        ) {
          Text(stringResource(R.string.mode_live_url), maxLines = 1, overflow = TextOverflow.Ellipsis)
        }
      }

      Card(
        colors =
          CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surface,
          ),
        shape = RoundedCornerShape(18.dp),
      ) {
        Column(
          modifier = Modifier.fillMaxWidth().padding(18.dp),
          verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
          Text(
            text =
              if (selectedMode == HostMode.BUNDLED) {
                stringResource(R.string.helper_bundled_mode)
              } else {
                stringResource(R.string.helper_live_mode)
              },
            style = MaterialTheme.typography.bodySmall,
            color = MaterialTheme.colorScheme.onSurfaceVariant,
          )

          if (selectedMode == HostMode.BUNDLED) {
            OutlinedTextField(
              value = supabaseUrl,
              onValueChange = {
                supabaseUrl = it
                validationError = null
              },
              label = { Text(stringResource(R.string.label_supabase_url)) },
              placeholder = { Text(stringResource(R.string.hint_supabase_url)) },
              singleLine = true,
              keyboardOptions =
                KeyboardOptions(
                  keyboardType = KeyboardType.Uri,
                  imeAction = ImeAction.Next,
                ),
              modifier = Modifier.fillMaxWidth().testTag("supabase_url_input"),
            )

            OutlinedTextField(
              value = supabaseAnonKey,
              onValueChange = {
                supabaseAnonKey = it
                validationError = null
              },
              label = { Text(stringResource(R.string.label_supabase_key)) },
              placeholder = { Text(stringResource(R.string.hint_supabase_key)) },
              singleLine = true,
              visualTransformation =
                if (showKey) VisualTransformation.None else PasswordVisualTransformation(),
              trailingIcon = {
                IconButton(
                  onClick = { showKey = !showKey },
                  modifier = Modifier.testTag("toggle_key_visibility_button"),
                ) {
                  Icon(
                    imageVector =
                      if (showKey) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                    contentDescription = stringResource(R.string.label_supabase_key),
                  )
                }
              },
              keyboardOptions =
                KeyboardOptions(
                  keyboardType = KeyboardType.Ascii,
                  imeAction = ImeAction.Done,
                ),
              modifier = Modifier.fillMaxWidth().testTag("supabase_key_input"),
            )
          } else {
            OutlinedTextField(
              value = liveUrl,
              onValueChange = {
                liveUrl = it
                validationError = null
              },
              label = { Text(stringResource(R.string.label_live_url)) },
              placeholder = { Text(stringResource(R.string.hint_live_url)) },
              singleLine = true,
              keyboardOptions =
                KeyboardOptions(
                  keyboardType = KeyboardType.Uri,
                  imeAction = ImeAction.Done,
                ),
              modifier = Modifier.fillMaxWidth().testTag("live_url_input"),
            )
          }

          if (validationError != null) {
            Text(
              text = validationError.orEmpty(),
              style = MaterialTheme.typography.bodySmall,
              color = MaterialTheme.colorScheme.error,
              modifier = Modifier.testTag("setup_validation_error"),
            )
          }
        }
      }

      Button(
        onClick = { submit("/") },
        modifier =
          Modifier
            .fillMaxWidth()
            .height(52.dp)
            .testTag("save_and_launch_button"),
        shape = RoundedCornerShape(14.dp),
      ) {
        Text(
          text = stringResource(R.string.action_launch),
          fontWeight = FontWeight.SemiBold,
        )
      }

      if (canCancel) {
        TextButton(
          onClick = onCancel,
          modifier =
            Modifier
              .align(Alignment.CenterHorizontally)
              .height(48.dp)
              .testTag("cancel_setup_button"),
        ) {
          Text(stringResource(R.string.action_cancel))
        }
      }
    }
  }
}

@SuppressLint("SetJavaScriptEnabled")
@Composable
private fun WebHostScreen(
  config: HostConfig,
  entryPath: String,
  launchNonce: Int,
  onOpenSetup: () -> Unit,
) {
  val context = LocalContext.current
  var webViewRef by remember { mutableStateOf<WebView?>(null) }
  var canGoBack by remember { mutableStateOf(false) }
  var loadingProgress by remember { mutableIntStateOf(0) }
  var pendingFileCallback by remember { mutableStateOf<ValueCallback<Array<Uri>>?>(null) }

  val filePickerLauncher =
    rememberLauncherForActivityResult(ActivityResultContracts.GetContent()) { pickedUri ->
      pendingFileCallback?.onReceiveValue(if (pickedUri != null) arrayOf(pickedUri) else null)
      pendingFileCallback = null
    }

  BackHandler(enabled = canGoBack) {
    webViewRef?.goBack()
  }

  Column(modifier = Modifier.fillMaxSize()) {
    HostControlBar(
      mode = config.mode,
      onHome = { webViewRef?.loadUrl(config.buildEntryUrl("/")) },
      onReload = { webViewRef?.reload() },
      onOpenSetup = onOpenSetup,
    )

    if (loadingProgress in 1..99) {
      LinearProgressIndicator(
        progress = { loadingProgress / 100f },
        modifier = Modifier.fillMaxWidth().height(2.dp),
      )
    }

    Box(
      modifier =
        Modifier
          .weight(1f)
          .fillMaxWidth()
          .navigationBarsPadding()
          .imePadding(),
    ) {
      key(
        config.mode,
        config.supabaseUrl,
        config.supabaseAnonKey,
        config.liveUrl,
        launchNonce,
      ) {
        AndroidView(
          modifier = Modifier.fillMaxSize().testTag("panel_bazaar_webview"),
          factory = { ctx ->
            WebView(ctx).apply {
              CookieManager.getInstance().setAcceptCookie(true)
              CookieManager.getInstance().setAcceptThirdPartyCookies(this, true)
              settings.apply {
                javaScriptEnabled = true
                domStorageEnabled = true
                databaseEnabled = true
                allowFileAccess = false
                allowContentAccess = true
                mediaPlaybackRequiresUserGesture = false
                useWideViewPort = true
                loadWithOverviewMode = true
                mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
              }

              webViewClient =
                object : WebViewClient() {
                  override fun shouldInterceptRequest(
                    view: WebView?,
                    request: WebResourceRequest?,
                  ): WebResourceResponse? {
                    if (config.mode != HostMode.BUNDLED || request == null) {
                      return super.shouldInterceptRequest(view, request)
                    }
                    val url = request.url ?: return null
                    if (url.scheme != "https" || url.host != BUNDLED_HOST) {
                      return super.shouldInterceptRequest(view, request)
                    }
                    return serveBundledAsset(
                      assets = ctx.assets,
                      rawPath = url.encodedPath ?: "/",
                      config = config,
                    )
                  }

                  override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?,
                  ): Boolean {
                    val uri = request?.url ?: return false
                    val scheme = uri.scheme?.lowercase()
                    val internalHost =
                      when (config.mode) {
                        HostMode.BUNDLED -> BUNDLED_HOST
                        HostMode.LIVE -> Uri.parse(config.origin()).host
                      }
                    if ((scheme == "https" || scheme == "http") && uri.host == internalHost) {
                      return false
                    }
                    try {
                      context.startActivity(Intent(Intent.ACTION_VIEW, uri))
                    } catch (_: ActivityNotFoundException) {
                      // No external handler installed in emulator; ignore gracefully.
                    }
                    return true
                  }

                  override fun onPageFinished(view: WebView?, url: String?) {
                    canGoBack = view?.canGoBack() == true
                    super.onPageFinished(view, url)
                  }
                }

              webChromeClient =
                object : WebChromeClient() {
                  override fun onProgressChanged(view: WebView?, newProgress: Int) {
                    loadingProgress = newProgress
                    super.onProgressChanged(view, newProgress)
                  }

                  override fun onShowFileChooser(
                    webView: WebView?,
                    filePathCallback: ValueCallback<Array<Uri>>?,
                    fileChooserParams: FileChooserParams?,
                  ): Boolean {
                    pendingFileCallback?.onReceiveValue(null)
                    pendingFileCallback = filePathCallback
                    val acceptTypes =
                      fileChooserParams?.acceptTypes?.filter { it.isNotBlank() }.orEmpty()
                    val mime =
                      when {
                        acceptTypes.isEmpty() -> "image/*"
                        acceptTypes.size > 1 && acceptTypes.all { it.startsWith("image/") } -> "image/*"
                        acceptTypes.first().contains("/") -> acceptTypes.first()
                        else -> "image/*"
                      }
                    return try {
                      filePickerLauncher.launch(mime)
                      true
                    } catch (_: ActivityNotFoundException) {
                      pendingFileCallback?.onReceiveValue(null)
                      pendingFileCallback = null
                      false
                    }
                  }
                }

              webViewRef = this
              loadUrl(config.buildEntryUrl(entryPath))
            }
          },
          update = { view ->
            webViewRef = view
            canGoBack = view.canGoBack()
          },
          onRelease = { view ->
            pendingFileCallback?.onReceiveValue(null)
            pendingFileCallback = null
            if (webViewRef === view) {
              webViewRef = null
            }
            view.stopLoading()
            view.destroy()
          },
        )
      }
    }
  }
}

@Composable
private fun HostControlBar(
  mode: HostMode,
  onHome: () -> Unit,
  onReload: () -> Unit,
  onOpenSetup: () -> Unit,
) {
  Surface(
    tonalElevation = 2.dp,
    color = MaterialTheme.colorScheme.surface,
  ) {
    Row(
      modifier =
        Modifier
          .fillMaxWidth()
          .statusBarsPadding()
          .padding(horizontal = 12.dp, vertical = 4.dp),
      verticalAlignment = Alignment.CenterVertically,
      horizontalArrangement = Arrangement.SpaceBetween,
    ) {
      Row(
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        modifier = Modifier.weight(1f),
      ) {
        Box(
          modifier =
            Modifier
              .size(8.dp)
              .clip(CircleShape)
              .background(MaterialTheme.colorScheme.primary),
        )
        Text(
          text = stringResource(R.string.app_name),
          style = MaterialTheme.typography.titleSmall,
          fontWeight = FontWeight.SemiBold,
          maxLines = 1,
          overflow = TextOverflow.Ellipsis,
        )
        Surface(
          color = MaterialTheme.colorScheme.primaryContainer,
          shape = RoundedCornerShape(999.dp),
        ) {
          Text(
            text =
              stringResource(
                if (mode == HostMode.BUNDLED) R.string.status_bundled_mode else R.string.status_live_mode,
              ),
            style = MaterialTheme.typography.labelSmall,
            color = MaterialTheme.colorScheme.onPrimaryContainer,
            modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
          )
        }
      }

      Row(verticalAlignment = Alignment.CenterVertically) {
        IconButton(
          onClick = onHome,
          modifier = Modifier.size(48.dp).testTag("host_home_button"),
        ) {
          Icon(
            imageVector = Icons.Rounded.Home,
            contentDescription = stringResource(R.string.desc_home),
          )
        }
        IconButton(
          onClick = onReload,
          modifier = Modifier.size(48.dp).testTag("host_reload_button"),
        ) {
          Icon(
            imageVector = Icons.Rounded.Refresh,
            contentDescription = stringResource(R.string.desc_reload),
          )
        }
        IconButton(
          onClick = onOpenSetup,
          modifier = Modifier.size(48.dp).testTag("host_settings_button"),
        ) {
          Icon(
            imageVector = Icons.Rounded.Settings,
            contentDescription = stringResource(R.string.desc_settings),
          )
        }
      }
    }
  }
}

private fun serveBundledAsset(
  assets: AssetManager,
  rawPath: String,
  config: HostConfig,
): WebResourceResponse {
  val cleanPath = rawPath.trimStart('/')
  if (cleanPath.contains("..")) {
    return WebResourceResponse(
      "text/plain",
      "UTF-8",
      403,
      "Forbidden",
      emptyMap(),
      ByteArrayInputStream(ByteArray(0)),
    )
  }

  val isRootOrHtml = cleanPath.isEmpty() || cleanPath == "index.html"
  if (!isRootOrHtml) {
    try {
      val stream = assets.open("web/$cleanPath")
      return WebResourceResponse(
        guessMimeType(cleanPath),
        "UTF-8",
        200,
        "OK",
        mapOf("Cache-Control" to "no-cache"),
        stream,
      )
    } catch (_: IOException) {
      // Static assets with non-HTML extensions should return 404 rather than HTML fallback.
      val looksLikeStaticAsset =
        cleanPath.startsWith("assets/") ||
          (cleanPath.substringAfterLast('/', "").contains('.') && !cleanPath.endsWith(".html"))
      if (looksLikeStaticAsset) {
        return WebResourceResponse(
          "text/plain",
          "UTF-8",
          404,
          "Not Found",
          emptyMap(),
          ByteArrayInputStream(ByteArray(0)),
        )
      }
    }
  }

  return serveInjectedIndexHtml(assets, config)
}

private fun serveInjectedIndexHtml(
  assets: AssetManager,
  config: HostConfig,
): WebResourceResponse {
  val rawHtml = assets.open("web/index.html").bufferedReader(Charsets.UTF_8).use { it.readText() }
  val envJson =
    JSONObject()
      .put("VITE_SUPABASE_URL", config.supabaseUrl.trim().removeSuffix("/"))
      .put("VITE_SUPABASE_ANON_KEY", config.supabaseAnonKey.trim())
      .toString()
      .replace("</", "<\\/")
  val injection = "<script>window.__PB_ENV__=$envJson;</script>"
  val headRegex = Regex("<head>", RegexOption.IGNORE_CASE)
  val injectedHtml =
    if (headRegex.containsMatchIn(rawHtml)) {
      rawHtml.replaceFirst(headRegex, "<head>$injection")
    } else {
      "$injection$rawHtml"
    }

  return WebResourceResponse(
    "text/html",
    "UTF-8",
    200,
    "OK",
    mapOf("Cache-Control" to "no-store"),
    ByteArrayInputStream(injectedHtml.toByteArray(Charsets.UTF_8)),
  )
}

private fun guessMimeType(path: String): String {
  return when (path.substringAfterLast('.', "").lowercase()) {
    "html", "htm" -> "text/html"
    "js", "mjs" -> "application/javascript"
    "css" -> "text/css"
    "json", "webmanifest" -> "application/json"
    "svg" -> "image/svg+xml"
    "png" -> "image/png"
    "jpg", "jpeg" -> "image/jpeg"
    "webp" -> "image/webp"
    "gif" -> "image/gif"
    "ico" -> "image/x-icon"
    "woff" -> "font/woff"
    "woff2" -> "font/woff2"
    "ttf" -> "font/ttf"
    "txt" -> "text/plain"
    else -> "application/octet-stream"
  }
}
