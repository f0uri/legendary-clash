package ma.legendaryclash.app.ui

import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.grid.GridCells
import androidx.compose.foundation.lazy.grid.LazyVerticalGrid
import androidx.compose.foundation.lazy.grid.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.Card
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DropdownMenu
import androidx.compose.material3.DropdownMenuItem
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import ma.legendaryclash.app.data.ApiClient
import ma.legendaryclash.app.data.BattlePlayer
import ma.legendaryclash.app.data.BattleUnit
import ma.legendaryclash.app.data.CollectionEntry

@Composable
fun LegendaryApp(vm: GameViewModel) {
    when {
        vm.loading -> LoadingScreen()
        vm.screen == Screen.AUTH -> AuthScreen(vm)
        else -> GameScaffold(vm)
    }
}

@Composable
private fun GameScaffold(vm: GameViewModel) {
    Column(Modifier.fillMaxSize().background(MaterialTheme.colorScheme.background)) {
        Row(Modifier.fillMaxWidth().padding(16.dp), horizontalArrangement = Arrangement.SpaceBetween, verticalAlignment = Alignment.CenterVertically) {
            Column { Text("ليجنداري كلاش", fontWeight = FontWeight.Bold, fontSize = 20.sp); Text(vm.user?.displayNameAr ?: "", color = MaterialTheme.colorScheme.primary, fontSize = 12.sp) }
            TextButton(onClick = { vm.logout() }) { Text("خروج") }
        }
        vm.error?.let { Text(it, color = Color(0xFFFF8DA1), modifier = Modifier.padding(horizontal = 16.dp), fontSize = 12.sp) }
        when (vm.screen) {
            Screen.HOME -> HomeScreen(vm)
            Screen.COLLECTION -> CollectionScreen(vm)
            Screen.DECKS -> DecksScreen(vm)
            Screen.BATTLE -> BattleScreen(vm)
            Screen.AUTH -> Unit
        }
    }
}

@Composable
private fun LoadingScreen() {
    Box(Modifier.fillMaxSize(), contentAlignment = Alignment.Center) { CircularProgressIndicator() }
}

@Composable
private fun AuthScreen(vm: GameViewModel) {
    var register by remember { mutableStateOf(false) }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var name by remember { mutableStateOf("") }
    Column(
        Modifier.fillMaxSize().background(Brush.verticalGradient(listOf(Color(0xFF1D1633), Color(0xFF080A12)))).verticalScroll(rememberScrollState()).padding(24.dp),
        verticalArrangement = Arrangement.Center, horizontalAlignment = Alignment.CenterHorizontally,
    ) {
        Text("✦", fontSize = 64.sp, color = MaterialTheme.colorScheme.primary)
        Text("ليجنداري كلاش", fontSize = 28.sp, fontWeight = FontWeight.Bold)
        Text("ساحة الأبطال", color = Color(0xFFA9B1C9), modifier = Modifier.padding(bottom = 24.dp))
        Card(Modifier.fillMaxWidth().padding(horizontal = 4.dp)) {
            Column(Modifier.padding(20.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(if (register) "إنشاء حساب جديد" else "تسجيل الدخول", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                if (register) OutlinedTextField(value = name, onValueChange = { name = it }, label = { Text("اسم المتحدي") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = email, onValueChange = { email = it }, label = { Text("البريد الإلكتروني") }, modifier = Modifier.fillMaxWidth())
                OutlinedTextField(value = password, onValueChange = { password = it }, label = { Text("كلمة المرور") }, visualTransformation = PasswordVisualTransformation(), modifier = Modifier.fillMaxWidth())
                vm.error?.let { Text(it, color = Color(0xFFFF8DA1), fontSize = 12.sp) }
                Button(onClick = { if (register) vm.register(email, password, name) else vm.login(email, password) }, enabled = !vm.busy, modifier = Modifier.fillMaxWidth()) {
                    if (vm.busy) CircularProgressIndicator(Modifier.size(18.dp), color = Color.Black) else Text(if (register) "إنشاء الحساب" else "دخول الساحة")
                }
                TextButton(onClick = { register = !register }) { Text(if (register) "لديك حساب؟ تسجيل الدخول" else "ليس لديك حساب؟ إنشاء حساب") }
            }
        }
    }
}

@Composable
private fun HomeScreen(vm: GameViewModel) {
    val user = vm.user ?: return
    LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(6.dp)) {
                    Text("أهلًا بك، ${user.displayNameAr}", fontSize = 20.sp, fontWeight = FontWeight.Bold)
                    Text("المستوى ${user.level} · التقييم ${user.pvpRating}", color = MaterialTheme.colorScheme.primary)
                    Text("◉ ${user.coins}   ♦ ${user.gems}   ⚔ ${user.wins} انتصار", color = Color(0xFFB9C1D9))
                }
            }
        }
        item { MenuButton("مجموعتي", "عرض البطاقات المملوكة") { vm.navigate(Screen.COLLECTION); vm.loadCollection() } }
        item { MenuButton("فرقي", "عرض الفريق النشط") { vm.navigate(Screen.DECKS); vm.loadDecks() } }
        item { MenuButton("ساحة القتال", "تحدي الذكاء الاصطناعي") { vm.navigate(Screen.DECKS); vm.loadDecks() } }
    }
}

@Composable
private fun MenuButton(title: String, subtitle: String, onClick: () -> Unit) {
    Card(onClick = onClick, modifier = Modifier.fillMaxWidth()) {
        Row(Modifier.padding(18.dp), verticalAlignment = Alignment.CenterVertically) {
            Text("✦", fontSize = 28.sp, color = MaterialTheme.colorScheme.primary)
            Spacer(Modifier.width(14.dp))
            Column { Text(title, fontWeight = FontWeight.Bold, fontSize = 17.sp); Text(subtitle, color = Color(0xFF939DB8), fontSize = 12.sp) }
        }
    }
}

@Composable
private fun CollectionScreen(vm: GameViewModel) {
    LazyVerticalGrid(columns = GridCells.Fixed(2), contentPadding = androidx.compose.foundation.layout.PaddingValues(12.dp), horizontalArrangement = Arrangement.spacedBy(10.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        items(vm.collection) { entry -> CollectionCardView(entry, vm.api) }
    }
}

@Composable
private fun CollectionCardView(entry: CollectionEntry, api: ApiClient) {
    Card(Modifier.fillMaxWidth()) {
        Column {
            Box(Modifier.fillMaxWidth().height(130.dp).background(Brush.verticalGradient(listOf(Color(0xFF3B2F55), Color(0xFF171B2B)))), contentAlignment = Alignment.Center) {
                val image = remember(entry.card.id) { api.imageUrl(entry.card) }
                if (image != null) AsyncImage(model = image, contentDescription = entry.card.nameAr, modifier = Modifier.fillMaxSize()) else Text(entry.card.glyph, fontSize = 52.sp)
            }
            Column(Modifier.padding(10.dp)) {
                Text(entry.card.nameAr, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                Text("المستوى ${entry.level} · الكمية ${entry.quantity}", color = Color(0xFF939DB8), fontSize = 10.sp)
                Text("صحة ${entry.card.hp} · هجوم ${entry.card.atk} · دفاع ${entry.card.def}", color = MaterialTheme.colorScheme.primary, fontSize = 10.sp)
            }
        }
    }
}

@Composable
private fun DecksScreen(vm: GameViewModel) {
    var difficulty by remember { mutableStateOf("normal") }
    var expanded by remember { mutableStateOf(false) }
    LazyColumn(Modifier.fillMaxSize().padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
        items(vm.decks.size) { index ->
            val deck = vm.decks[index]
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    Text(deck.nameAr, fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Text(if (deck.isActive) "الفريق النشط" else "فريق محفوظ", color = if (deck.isActive) MaterialTheme.colorScheme.primary else Color.Gray, fontSize = 12.sp)
                    deck.cards.filter { it.isMonster }.forEach { Text("${it.card.glyph} ${it.card.nameAr}", fontSize = 13.sp) }
                    Text("بطاقات الدعم: ${deck.cards.count { !it.isMonster }}", color = Color(0xFF939DB8), fontSize = 12.sp)
                }
            }
        }
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text("بدء تحدي PvE", fontWeight = FontWeight.Bold, fontSize = 18.sp)
                    Box {
                        OutlinedButton(onClick = { expanded = true }) { Text(when (difficulty) { "easy" -> "مبتدئ"; "hard" -> "محترف"; else -> "متحدٍ" }) }
                        DropdownMenu(expanded = expanded, onDismissRequest = { expanded = false }) {
                            listOf("easy" to "مبتدئ", "normal" to "متحدٍ", "hard" to "محترف").forEach { (value, label) -> DropdownMenuItem(text = { Text(label) }, onClick = { difficulty = value; expanded = false }) }
                        }
                    }
                    Button(onClick = { vm.startPve(difficulty) }, enabled = !vm.busy && vm.decks.isNotEmpty(), modifier = Modifier.fillMaxWidth()) { Text("بدء المعركة") }
                    Text("بناء الفريق وتعديله متاح من واجهة الويب في هذا الإصدار.", color = Color(0xFF939DB8), fontSize = 11.sp)
                }
            }
        }
    }
}

@Composable
private fun BattleScreen(vm: GameViewModel) {
    val state = vm.battle ?: return
    val me = vm.user?.id
    val player = state.players.firstOrNull { it.id == me } ?: state.players.firstOrNull() ?: return
    val enemy = state.players.firstOrNull { it.id != player.id } ?: return
    val yourTurn = state.activePlayerId == me && state.status == "active"
    LazyColumn(Modifier.fillMaxSize().padding(12.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        item { Text("الدور ${state.turn} — ${if (state.status == "finished") if (state.winnerId == me) "النصر لك" else "انتهت المعركة" else if (yourTurn) "دورك" else "دور الخصم"}", fontSize = 18.sp, fontWeight = FontWeight.Bold) }
        item { TeamView(enemy) }
        item { TeamView(player) }
        if (state.status == "active") {
            item {
                Card(Modifier.fillMaxWidth()) {
                    Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("الطاقة ${player.energy} / ${player.maxEnergy}", color = MaterialTheme.colorScheme.primary)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            Button(onClick = { vm.act("attack") }, enabled = yourTurn && !vm.busy) { Text("هجوم") }
                            OutlinedButton(onClick = { vm.act("defend") }, enabled = yourTurn && !vm.busy) { Text("دفاع") }
                            TextButton(onClick = { vm.act("end_turn") }, enabled = yourTurn && !vm.busy) { Text("إنهاء الدور") }
                        }
                        val unit = player.team.getOrNull(player.activeIndex)
                        unit?.skills?.forEach { skill ->
                            Button(onClick = { vm.act("skill", skillId = skill.id) }, enabled = yourTurn && !vm.busy && skill.cooldownRemaining == 0 && player.energy >= skill.energyCost, modifier = Modifier.fillMaxWidth()) {
                                Text("${skill.nameAr} — ${skill.energyCost} طاقة" + if (skill.cooldownRemaining > 0) " (جاهزة بعد ${skill.cooldownRemaining})" else "")
                            }
                        }
                        player.hand.forEach { cardId ->
                            val card = player.supportCards.firstOrNull { it.id == cardId } ?: return@forEach
                            OutlinedButton(onClick = { vm.act("play_card", cardId = card.id) }, enabled = yourTurn && !vm.busy && player.energy >= card.energyCost, modifier = Modifier.fillMaxWidth()) { Text("${card.nameAr} — ${card.energyCost} طاقة") }
                        }
                        if (vm.busy) CircularProgressIndicator(Modifier.size(22.dp))
                    }
                }
            }
        }
        item {
            Card(Modifier.fillMaxWidth()) {
                Column(Modifier.padding(12.dp)) {
                    Text("سجل المعركة", fontWeight = FontWeight.Bold)
                    state.log.takeLast(12).reversed().forEach { Text("د${it.turn}: ${it.messageAr}", fontSize = 11.sp, color = Color(0xFFAAB2C9)) }
                }
            }
        }
    }
}

@Composable
private fun TeamView(player: BattlePlayer) {
    Card(Modifier.fillMaxWidth()) {
        Column(Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
            Text(player.nameAr, fontWeight = FontWeight.Bold, fontSize = 16.sp)
            player.team.forEachIndexed { index, unit -> UnitView(unit, index == player.activeIndex) }
        }
    }
}

@Composable
private fun UnitView(unit: BattleUnit, active: Boolean) {
    Card(Modifier.fillMaxWidth(), shape = RoundedCornerShape(10.dp)) {
        Row(Modifier.padding(10.dp), verticalAlignment = Alignment.CenterVertically) {
            Text(unit.glyph, fontSize = 30.sp)
            Spacer(Modifier.width(10.dp))
            Column(Modifier.weight(1f)) {
                Row(Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
                    Text(unit.nameAr, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    Text(if (active) "نشط" else "", color = MaterialTheme.colorScheme.primary, fontSize = 11.sp)
                }
                LinearProgressIndicator(progress = { if (unit.maxHp > 0) unit.hp.toFloat() / unit.maxHp else 0f }, modifier = Modifier.fillMaxWidth().padding(vertical = 4.dp))
                Text("${unit.hp} / ${unit.maxHp} · ⚔ ${unit.atk} · ⛨ ${unit.def}", fontSize = 10.sp, color = Color(0xFF939DB8))
                if (unit.statuses.isNotEmpty()) Text(unit.statuses.joinToString(" · ") {
                    val label = when (it.type) {
                        "burn" -> "حرق"; "poison" -> "سم"; "freeze" -> "تجميد"; "stun" -> "ذهول"; "weaken" -> "ضعف"
                        "shield" -> "درع"; "regeneration" -> "تجدد"; "strengthen" -> "تقوية"; else -> "تدوير"
                    }
                    "$label ${it.duration}"
                }, fontSize = 10.sp, color = Color(0xFFD8B168))
            }
        }
    }
}
