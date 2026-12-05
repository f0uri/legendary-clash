package ma.legendaryclash.app

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import androidx.lifecycle.viewmodel.compose.viewModel
import ma.legendaryclash.app.data.ApiClient
import ma.legendaryclash.app.ui.GameViewModel
import ma.legendaryclash.app.ui.LegendaryApp

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                MaterialTheme(colorScheme = darkColorScheme(
                    primary = Color(0xFFE8BD68), secondary = Color(0xFF9B82E8),
                    background = Color(0xFF080A12), surface = Color(0xFF111522),
                )) {
                    Surface(modifier = Modifier.fillMaxSize()) {
                        val vm: GameViewModel = viewModel { GameViewModel(ApiClient(BuildConfig.API_BASE_URL)) }
                        LegendaryApp(vm)
                    }
                }
            }
        }
    }
}
