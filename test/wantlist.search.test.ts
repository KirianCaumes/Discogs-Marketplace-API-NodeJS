import assert from 'node:assert'
import { describe, test } from 'node:test'
import url from 'url'
import { chromium } from 'patchright'
import { DiscogsMarketplace } from '../src/index'

// Discogs personal access token of `.env.test`, which the Discogs API requires
const token = process.env.DISCOGS_TOKEN ?? ''

void describe('Test wantlist functionality', () => {
    void test("It should get the releases of a user's wantlist", async () => {
        const ids = await DiscogsMarketplace.getWantlistReleaseIds('Kirian_', { token })

        assert.ok(ids.length > 0)
        assert.ok(ids.every(x => Number.isInteger(x) && x > 0))
        assert.strictEqual(new Set(ids).size, ids.length)
    })

    void test("It should get only the releases for sale of a user's wantlist", async () => {
        const [ids, idsForSale] = await Promise.all([
            DiscogsMarketplace.getWantlistReleaseIds('Kirian_', { token }),
            DiscogsMarketplace.getWantlistReleaseIds('Kirian_', { onlyForSale: true }),
        ])

        assert.ok(idsForSale.length > 0)
        assert.ok(idsForSale.length <= ids.length)
        assert.ok(idsForSale.every(x => ids.includes(x)))
    })

    void test('It should use the provided browser context for the releases for sale, and not close it', async () => {
        // A regular Chrome, as a context is used as is
        const browser = await chromium.launch({ channel: 'chrome', headless: false })

        try {
            const context = await browser.newContext()
            const ids = await DiscogsMarketplace.getWantlistReleaseIds('Kirian_', { onlyForSale: true }, context)

            assert.ok(ids.length > 0)

            // Still open
            await (await context.newPage()).close()
        } finally {
            await browser.close()
        }
    })

    void test('It should not allow a token with the releases for sale', async () => {
        await assert.rejects(async () => {
            // @ts-expect-error The token cannot be used with `onlyForSale`
            await DiscogsMarketplace.getWantlistReleaseIds('Kirian_', { token: 'token', onlyForSale: true })
            throw new Error('Type only check')
        })
    })

    void test('It should not allow neither a token nor the releases for sale', async () => {
        await assert.rejects(async () => {
            // @ts-expect-error Either a token or `onlyForSale` is required
            await DiscogsMarketplace.getWantlistReleaseIds('Kirian_')
            throw new Error('Type only check')
        })
    })

    void test('It should fail on an unknown user', async () => {
        await assert.rejects(DiscogsMarketplace.getWantlistReleaseIds('nonexistentuser12345', { token }), {
            message: 'User does not exist or may have been deleted.',
        })
    })

    void test('It should return nothing for sale for an unknown user', async () => {
        const ids = await DiscogsMarketplace.getWantlistReleaseIds('nonexistentuser12345', { onlyForSale: true })

        assert.deepStrictEqual(ids, [])
    })

    void test("It should search the listings of a user's wantlist", async () => {
        const releaseIds = await DiscogsMarketplace.getWantlistReleaseIds('Kirian_', { onlyForSale: true })
        const res = await DiscogsMarketplace.search({ releaseIds, limit: 50 })

        assert.ok(res.total > 0)
        assert.ok(res.items.every(x => releaseIds.includes(x.release.id)))
        assert.strictEqual(url.parse(res.urlGenerated, true).query.release?.length, releaseIds.length)
    })

    void test("It should combine a user's wantlist with a seller", async () => {
        const releaseIds = await DiscogsMarketplace.getWantlistReleaseIds('Kirian_', { token })
        const res = await DiscogsMarketplace.search({ releaseIds, sellerIds: [1240899] })

        assert.ok(res.items.every(x => x.seller.id === 1240899 && releaseIds.includes(x.release.id)))
        assert.strictEqual(url.parse(res.urlGenerated, true).query.seller, '1240899')
    })
})
