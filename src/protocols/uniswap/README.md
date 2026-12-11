# Uniswap

Read-only адаптер Uniswap v3 для Ethereum Mainnet и Arbitrum One.
Пары: WETH/USDC и WBTC/USDC в обеих сетях, WETH/USDC.e и WBTC/USDC.e только в Arbitrum. Все fee tiers
из найденных NFT разрешены; токены проверяются по фиксированным адресам сети.

`config.ts` содержит отдельно проверенные deployments Factory/Position Manager.
`abi.ts` — только необходимые view-методы, без операций подписи или симуляции.
`read-positions.ts` принимает Public Client с явной сетью и публичный адрес:
balanceOf → tokenOfOwnerByIndex → positions → Factory.getPool → состояние пула.
Проверяются chain ID RPC, токены/fee пула, цена/tick и hash блока после чтения.

Все eth_call привязаны к одному номеру блока на сеть. NFT перечисляются порциями
по 20 без скрытого ограничения количества; одновременно выполняются до 4 RPC.
Состояния пулов и ticks переиспользуются в пределах снимка. Ошибки отдельных NFT
отражаются в failedCount; ошибка перечисления, реорганизация и таймаут отклоняют
снимок. TanStack Query сохраняет предыдущий снимок при отклонении обновления.
Бюджет снимка — 90 секунд; отмена проверяется до/после RPC и между порциями.
Уже отправленный транспортом запрос может завершиться после отмены, но не публикует
результат и не запускает дальнейшие чтения.

`math.ts` использует bigint: Q64.96 для цены, TickMath и округление вниз для состава;
fee growth X128 с вычитанием modulo 2^256 и uint128 арифметикой Position Manager.
TickMath адаптирован из MIT Uniswap v3-sdk, лицензия в LICENSES/uniswap-v3-sdk-MIT.txt.
Нет SDK-зависимости и преобразования количества токенов в Number.

Нулевая ликвидность не означает пустую NFT: сохранённые tokensOwed учитываются,
даже если ticks уже очищены. Средства к получению включают несобранные комиссии
и, возможно, снятый ранее капитал. Это текущая оценка, а не история прибыли.
Расчёт может отличаться от фактического collect на несколько минимальных единиц
из-за округления внутри core; транзакции collect не выполняются.

`collectableFees` известен только при нулевом сохранённом tokensOwed конкретного
токена: тогда в collectable входит только новый fee growth. При ненулевом долге
поле отсутствует, поскольку он может смешивать капитал и комиссии. Это текущие
несобранные комиссии, не исторические Fees earned.

Возвращаются только NFT непосредственно на адресе. Staking/vault, сторонние Position
Managers, v2/v4, PnL и IL не поддерживаются. Для очень больших портфелей или медленного
RPC бюджет снимка может быть исчерпан; требуется повторное обновление/другой публичный
RPC, результат не выдаётся как полный. USD-оценка выполняется выше адаптера через
общий /api/prices и отдельные контрактные котировки WETH/WBTC/USDC/USDC.e.
WBTC имеет 8 decimals, WETH — 18, USDC/USDC.e — 6. Цена и диапазон нормализованы
до 18 знаков в stablecoin за WETH либо WBTC с учётом порядка токенов пула.

Источники, проверены 7 декабря 2026:

- [Ethereum deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-ethereum-deployments)
- [Arbitrum deployments](https://developers.uniswap.org/docs/protocols/v3/deployments/v3-arbitrum-deployments)
- [Position fetching](https://developers.uniswap.org/docs/sdks/v3/guides/managing-liquidity/position-fetching)
- [Position Manager](https://github.com/Uniswap/v3-periphery/blob/main/contracts/NonfungiblePositionManager.sol)
- [WETH deployments](https://github.com/Uniswap/sdks/blob/main/sdks/sdk-core/src/entities/weth9.ts)

Контракты WBTC и 8 decimals проверены 9 декабря 2026:

- [WBTC Ethereum](https://etherscan.io/token/0x2260fac5e5542a773aa44fbcfedf7c193bc2c599)
- [WBTC Arbitrum One](https://arbiscan.io/token/0x2f2a2543B76A4166549F7aaB2e75Bef0aefC5B0f)
