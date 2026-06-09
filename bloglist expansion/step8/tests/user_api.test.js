const { test, after, beforeEach, describe } = require('node:test')
const assert = require('node:assert')
const mongoose = require('mongoose')
const bcrypt = require('bcrypt')
const supertest = require('supertest')

const app = require('../app')
const User = require('../models/user')

const api = supertest(app)

const usersInDb = async () => {
  const users = await User.find({})
  return users.map((u) => u.toJSON())
}

describe('users api', () => {
  beforeEach(async () => {
    await User.deleteMany({})

    const passwordHash = await bcrypt.hash('sekret', 10)
    const user = new User({ username: 'root', name: 'Superuser', passwordHash })
    await user.save()
  })

  test('creation succeeds with a fresh username', async () => {
    const usersAtStart = await usersInDb()

    const newUser = {
      username: 'hellas',
      name: 'Arto Hellas',
      password: 'salainen',
    }

    await api
      .post('/api/users')
      .send(newUser)
      .expect(201)
      .expect('Content-Type', /application\/json/)

    const usersAtEnd = await usersInDb()
    assert.strictEqual(usersAtEnd.length, usersAtStart.length + 1)

    const usernames = usersAtEnd.map((u) => u.username)
    assert.ok(usernames.includes(newUser.username))
  })

  test('GET /api/users returns users without passwordHash', async () => {
    const response = await api
      .get('/api/users')
      .expect(200)
      .expect('Content-Type', /application\/json/)

    assert.ok(Array.isArray(response.body))
    for (const u of response.body) {
      assert.ok(u.id)
      assert.strictEqual(u.passwordHash, undefined)
      assert.strictEqual(u._id, undefined)
    }
  })

  test('creation fails with 400 if username is missing', async () => {
    const usersAtStart = await usersInDb()

    const result = await api
      .post('/api/users')
      .send({ name: 'No Username', password: 'secret' })
      .expect(400)
      .expect('Content-Type', /application\/json/)

    assert.match(result.body.error, /username/i)

    const usersAtEnd = await usersInDb()
    assert.strictEqual(usersAtEnd.length, usersAtStart.length)
  })

  test('creation fails with 400 if password is missing', async () => {
    const usersAtStart = await usersInDb()

    const result = await api
      .post('/api/users')
      .send({ username: 'newuser', name: 'No Password' })
      .expect(400)
      .expect('Content-Type', /application\/json/)

    assert.match(result.body.error, /password/i)

    const usersAtEnd = await usersInDb()
    assert.strictEqual(usersAtEnd.length, usersAtStart.length)
  })

  test('creation fails with 400 if username is shorter than 3 characters', async () => {
    const usersAtStart = await usersInDb()

    const result = await api
      .post('/api/users')
      .send({ username: 'ab', name: 'Too Short', password: 'secret' })
      .expect(400)
      .expect('Content-Type', /application\/json/)

    assert.match(result.body.error, /username/i)

    const usersAtEnd = await usersInDb()
    assert.strictEqual(usersAtEnd.length, usersAtStart.length)
  })

  test('creation fails with 400 if password is shorter than 3 characters', async () => {
    const usersAtStart = await usersInDb()

    const result = await api
      .post('/api/users')
      .send({ username: 'shortpw', name: 'Short PW', password: 'ab' })
      .expect(400)
      .expect('Content-Type', /application\/json/)

    assert.match(result.body.error, /password/i)

    const usersAtEnd = await usersInDb()
    assert.strictEqual(usersAtEnd.length, usersAtStart.length)
  })

  test('creation fails with 400 if username is already taken', async () => {
    const usersAtStart = await usersInDb()

    const result = await api
      .post('/api/users')
      .send({ username: 'root', name: 'Duplicate', password: 'secret' })
      .expect(400)
      .expect('Content-Type', /application\/json/)

    assert.match(result.body.error, /unique/i)

    const usersAtEnd = await usersInDb()
    assert.strictEqual(usersAtEnd.length, usersAtStart.length)
  })
})

describe('login api', () => {
  beforeEach(async () => {
    await User.deleteMany({})
    const passwordHash = await bcrypt.hash('sekret', 10)
    const user = new User({ username: 'root', name: 'Superuser', passwordHash })
    await user.save()
  })

  test('login succeeds and returns a token with valid credentials', async () => {
    const response = await api
      .post('/api/login')
      .send({ username: 'root', password: 'sekret' })
      .expect(200)
      .expect('Content-Type', /application\/json/)

    assert.ok(response.body.token, 'expected a token in response')
    assert.strictEqual(response.body.username, 'root')
  })

  test('login fails with 401 if password is wrong', async () => {
    const response = await api
      .post('/api/login')
      .send({ username: 'root', password: 'wrong' })
      .expect(401)

    assert.match(response.body.error, /invalid/i)
  })

  test('login fails with 401 if user does not exist', async () => {
    await api
      .post('/api/login')
      .send({ username: 'nope', password: 'whatever' })
      .expect(401)
  })
})

after(async () => {
  await mongoose.connection.close()
})
