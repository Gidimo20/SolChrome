#!/usr/bin/env bash
# Scaffolds the solchrome project structure.
# Usage: bash setup.sh

set -e

mkdir -p solchrome/app/api/{price,trending,whales,birdeye-price,jupiter,rugcheck}
mkdir -p solchrome/components
mkdir -p solchrome/lib

cd solchrome

# Root
touch .env.local

# App
touch app/page.tsx app/layout.tsx

# API routes
touch app/api/price/route.ts
touch app/api/trending/route.ts
touch app/api/whales/route.ts
touch app/api/birdeye-price/route.ts
touch app/api/jupiter/route.ts
touch app/api/rugcheck/route.ts

# Components
touch components/PriceCard.tsx
touch components/SolChart.tsx
touch components/TrendingTokens.tsx
touch components/DexCompare.tsx
touch components/WhaleAlerts.tsx
touch components/RugCheck.tsx
touch components/SwapBox.tsx

# Lib
touch lib/helius.ts      # FOR WHALES
touch lib/birdeye.ts     # FOR PRICE + CHART + DEX
touch lib/coingecko.ts   # BACKUP PRICE
touch lib/jupiter.ts     # FOR SWAP
touch lib/utils.ts

# Keep secrets out of GitHub
cat > .gitignore <<'EOF'
node_modules/
.next/
.env.local
.env*.local
.DS_Store
EOF

echo "solchrome structure created."
