# 🔍 Instruções de Debug - Adversário e Telefone

## Situação Atual
Você pediu para exibir o nome do adversário e telefone com link WhatsApp no dashboard.
O código foi corrigido e adicionar debug visual, mas ainda não está aparecendo na tela.

**6 commits foram feitos** para:
1. Corrigir a lógica de carregamento de nomes
2. Remover query inválida
3. Adicionar debug visual (BOX AMARELO)
4. Adicionar console.logs no servidor
5. Desabilitar cache

---

## ⚡ Próximos Passos

### PASSO 1: Verificar Banco de Dados (IMPORTANTE!)

Acesse https://supabase.com/dashboard → SQL Editor e execute:

```sql
SELECT id, full_name, phone, email FROM profiles LIMIT 10;
```

**Tire screenshot e responda:**
- Os campos `full_name` e `phone` têm valores ou são NULL?

### PASSO 2: Deploy no Hostinger

```bash
git pull origin main
npm run build
```

### PASSO 3: Testar no Dashboard

1. Acesse o dashboard
2. Procure o BOX AMARELO com "🔍 DEBUG DADOS DO MATCH:"
3. Tire screenshot

### PASSO 4: Verificar Console

Pressione F12 → Console e procure por mensagens com "🔍 DASHBOARD"

---

## 📊 O Que Pode Estar Errado

- **60%**: Dados vazios no banco (full_name/phone são NULL)
- **30%**: Nenhuma rodada aberta ou match disponível
- **10%**: Bug no código

---

## 📧 Me Envie

1. Screenshot do resultado SQL (PASSO 1)
2. Screenshot do BOX AMARELO (PASSO 3)
3. Mensagens do console (PASSO 4)

Baseado nisso, vou fazer a correção final!
