package ma.legendaryclash.app.ui

import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import ma.legendaryclash.app.data.ApiClient
import ma.legendaryclash.app.data.ApiException
import ma.legendaryclash.app.data.BattleState
import ma.legendaryclash.app.data.CollectionEntry
import ma.legendaryclash.app.data.Deck
import ma.legendaryclash.app.data.Player
import org.json.JSONObject

enum class Screen { AUTH, HOME, COLLECTION, DECKS, BATTLE }

class GameViewModel(val api: ApiClient) : ViewModel() {
    var screen by mutableStateOf(Screen.AUTH)
        private set
    var user by mutableStateOf<Player?>(null)
        private set
    var collection by mutableStateOf<List<CollectionEntry>>(emptyList())
        private set
    var decks by mutableStateOf<List<Deck>>(emptyList())
        private set
    var battle by mutableStateOf<BattleState?>(null)
        private set
    var loading by mutableStateOf(true)
        private set
    var busy by mutableStateOf(false)
        private set
    var error by mutableStateOf<String?>(null)
        private set

    init { restoreSession() }

    private fun restoreSession() {
        viewModelScope.launch {
            loading = true
            try {
                user = withContext(Dispatchers.IO) { api.me() }
                screen = Screen.HOME
            } catch (exception: ApiException) {
                if (exception.statusCode != 401) error = exception.message
            } catch (exception: Exception) {
                error = exception.message
            } finally { loading = false }
        }
    }

    fun login(email: String, password: String) = authenticate { api.login(email, password) }
    fun register(email: String, password: String, name: String) = authenticate { api.register(email, password, name) }

    private fun authenticate(block: () -> Player) {
        viewModelScope.launch {
            busy = true; error = null
            try {
                user = withContext(Dispatchers.IO) { block() }
                screen = Screen.HOME
            } catch (exception: Exception) { error = exception.message }
            finally { busy = false }
        }
    }

    fun logout() {
        viewModelScope.launch {
            try { withContext(Dispatchers.IO) { api.logout() } }
            catch (exception: Exception) { error = "تعذر تسجيل الخروج من الخادم: ${exception.message}" }
            finally { user = null; battle = null; screen = Screen.AUTH }
        }
    }

    fun navigate(next: Screen) { screen = next; error = null }

    fun loadCollection() {
        viewModelScope.launch {
            loading = true; error = null
            try { collection = withContext(Dispatchers.IO) { api.collection() } }
            catch (exception: Exception) { error = exception.message }
            finally { loading = false }
        }
    }

    fun loadDecks() {
        viewModelScope.launch {
            loading = true; error = null
            try { decks = withContext(Dispatchers.IO) { api.decks() } }
            catch (exception: Exception) { error = exception.message }
            finally { loading = false }
        }
    }

    fun startPve(difficulty: String) {
        val deck = decks.firstOrNull { it.isActive } ?: decks.firstOrNull()
        if (deck == null) { error = "أنشئ فريقًا من ثلاثة وحوش أولًا."; return }
        viewModelScope.launch {
            busy = true; error = null
            try {
                battle = withContext(Dispatchers.IO) { api.startPve(deck.id, difficulty) }
                screen = Screen.BATTLE
            } catch (exception: Exception) { error = exception.message }
            finally { busy = false }
        }
    }

    fun act(type: String, skillId: String? = null, cardId: String? = null, targetUid: String? = null) {
        val current = battle ?: return
        val action = JSONObject().put("type", type)
        skillId?.let { action.put("skillId", it) }
        cardId?.let { action.put("cardId", it) }
        targetUid?.let { action.put("targetUid", it) }
        viewModelScope.launch {
            busy = true; error = null
            try {
                battle = withContext(Dispatchers.IO) { api.battleAction(current.id, action) }
                if (battle?.status == "finished") user = withContext(Dispatchers.IO) { api.me() }
            } catch (exception: Exception) { error = exception.message }
            finally { busy = false }
        }
    }
}
