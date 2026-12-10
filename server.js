const crypto = require('crypto');
const dotenv = require('dotenv');
const express = require('express');
const cors = require('cors');
const http = require('http');
const path = require('path');
const session = require('express-session');
const { Server } = require('socket.io');
const connectDB = require('./config/db');
const seedSampleOrders = require('./config/seed');
const Order = require('./models/Order');
const orderRoutes = require('./routes/orderRoutes');
const { notFound, errorHandler } = require('./middleware/errorHandler');

dotenv.config({ path: path.join(__dirname, '.env') });

const app = express();
const server = http.createServer(app);
const io = new Server(server);
const PORT = process.env.PORT || 3000;
const publicDirectory = path.join(__dirname, '..', 'public');
const secureCookies = process.env.NODE_ENV === 'production';
const sessionSecret =
  process.env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
const sessionCookieNames = {
  admin: 'parcel.admin.sid',
  customer: 'parcel.customer.sid',
};
const sessionStores = {
  admin: new session.MemoryStore(),
  customer: new session.MemoryStore(),
};
const authenticatedSocketIdsBySession = new Map();
const orderStatuses = Order.orderStatuses;

function createSessionMiddleware(role) {
  return session({
    name: sessionCookieNames[role],
    secret: sessionSecret,
    store: sessionStores[role],
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: secureCookies,
      maxAge: 2 * 60 * 60 * 1000,
    },
  });
}

const sessionMiddlewares = {
  admin: createSessionMiddleware('admin'),
  customer: createSessionMiddleware('customer'),
};

const customerDashboardPage = path.join(
  __dirname,
  '..',
  'views',
  'customer.html',
);
const adminDashboardPage = path.join(__dirname, '..', 'views', 'admin.html');

function getCustomerRoom(customerName) {
  return `customer:${customerName.toLowerCase()}`;
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function getSessionKey(role, sessionId) {
  return `${role}:${sessionId}`;
}

async function getOrders() {
  return Order.find().sort({ createdAt: -1 }).lean();
}

function registerAuthenticatedSocket(socket, role, sessionId) {
  const sessionKey = getSessionKey(role, sessionId);
  let socketIds = authenticatedSocketIdsBySession.get(sessionKey);
  if (!socketIds) {
    socketIds = new Set();
    authenticatedSocketIdsBySession.set(sessionKey, socketIds);
  }
  socketIds.add(socket.id);
}

function removeAuthenticatedSocket(socket) {
  const sessionKey = getSessionKey(
    socket.data.sessionRole,
    socket.request.sessionID,
  );
  const socketIds = authenticatedSocketIdsBySession.get(sessionKey);
  if (!socketIds) {
    return;
  }

  socketIds.delete(socket.id);
  if (socketIds.size === 0) {
    authenticatedSocketIdsBySession.delete(sessionKey);
  }
}

function disconnectAuthenticatedSockets(role, sessionId) {
  const sessionKey = getSessionKey(role, sessionId);
  const socketIds = authenticatedSocketIdsBySession.get(sessionKey);
  if (!socketIds) {
    return;
  }

  for (const socketId of socketIds) {
    const authenticatedSocket = io.sockets.sockets.get(socketId);
    if (authenticatedSocket) {
      authenticatedSocket.emit('session-ended');
      authenticatedSocket.disconnect(true);
    }
  }
  authenticatedSocketIdsBySession.delete(sessionKey);
}

function rejectSocketForRole(socket, role) {
  socket.emit(
    role === 'admin' ? 'admin-access-denied' : 'customer-access-denied',
  );
  socket.disconnect(true);
}

function withAuthenticatedRole(socket, role, action) {
  if (socket.data.sessionRole !== role) {
    rejectSocketForRole(socket, role);
    return;
  }

  const sessionId = socket.request.sessionID;
  if (!sessionId) {
    rejectSocketForRole(socket, role);
    return;
  }

  sessionStores[role].get(sessionId, (error, storedSession) => {
    if (error) {
      console.error(`Could not verify a ${role} socket session:`, error);
      if (role === 'admin') {
        socket.emit('admin-update-result', {
          success: false,
          message: 'Could not verify the admin session. Please sign in again.',
        });
      } else {
        socket.emit('customer-access-denied');
      }
      socket.disconnect(true);
      return;
    }

    if (!storedSession || storedSession.role !== role) {
      rejectSocketForRole(socket, role);
      return;
    }

    action(sessionId, storedSession);
  });
}

async function updateOrderStatus(socket, request) {
  if (
    !request ||
    typeof request.orderId !== 'string' ||
    typeof request.status !== 'string'
  ) {
    socket.emit('admin-update-result', {
      success: false,
      message: 'Choose an order and a valid status.',
    });
    return;
  }

  const orderId = request.orderId.trim().toUpperCase();
  if (!orderStatuses.includes(request.status)) {
    socket.emit('admin-update-result', {
      success: false,
      message: 'Choose a valid order status.',
    });
    return;
  }

  try {
    const order = await Order.findOneAndUpdate(
      { orderId },
      { status: request.status },
      { new: true, runValidators: true },
    ).lean();

    if (!order) {
      socket.emit('admin-update-result', {
        success: false,
        message: 'That order does not exist.',
      });
      return;
    }

    io.to(getCustomerRoom(order.customerName)).emit(
      'order-status-updated',
      order,
    );
    io.to('admin-dashboard').emit('orders-list', await getOrders());
    socket.emit('admin-update-result', {
      success: true,
      message: `Order ${order.orderId} is now ${order.status}.`,
      order,
    });
  } catch (error) {
    console.error('Could not update the order status:', error);
    socket.emit('admin-update-result', {
      success: false,
      message: 'Could not update the order. Please try again.',
    });
  }
}

app.set('trust proxy', secureCookies ? 1 : false);
app.set('io', io);
app.locals.sessionMiddlewares = sessionMiddlewares;
app.use(cors());
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(express.static(publicDirectory, { index: false }));
app.get('/vendor/axios.min.js', (request, response, next) => {
  response.sendFile(
    path.join(__dirname, '..', 'node_modules', 'axios', 'dist', 'axios.min.js'),
    (error) => {
      if (error) {
        next(error);
      }
    },
  );
});
app.use('/api/orders', orderRoutes);
app.use('/api', notFound);

app.get('/', (request, response) => {
  response.set('Cache-Control', 'no-store');
  response.sendFile(path.join(publicDirectory, 'index.html'));
});

app.post('/login', (request, response, next) => {
  const body = request.body || {};
  const enteredName = typeof body.name === 'string' ? body.name.trim() : '';
  const normalizedName = enteredName.toLowerCase();
  const isAdmin = normalizedName === 'admin';
  const adminLogin = body.destination === 'admin';

  if (adminLogin && !isAdmin) {
    response.redirect('/admin?error=invalid-name');
    return;
  }

  const finishLogin = (customer) => {
    if (!isAdmin && !customer) {
      response.redirect('/?error=unknown-customer');
      return;
    }

    const role = isAdmin ? 'admin' : 'customer';
    const sessionMiddleware = sessionMiddlewares[role];
    sessionMiddleware(request, response, (middlewareError) => {
      if (middlewareError) {
        next(middlewareError);
        return;
      }

      const previousSessionId = request.sessionID;
      request.session.regenerate((error) => {
        if (error) {
          next(error);
          return;
        }

        disconnectAuthenticatedSockets(role, previousSessionId);
        request.session.role = role;
        if (customer) {
          request.session.customerName = customer.customerName;
        }

        request.session.save((saveError) => {
          if (saveError) {
            next(saveError);
            return;
          }
          response.redirect(isAdmin ? '/admin' : '/customer');
        });
      });
    });
  };

  if (isAdmin) {
    finishLogin(null);
    return;
  }

  Order.findOne({
    customerName: {
      $regex: `^${escapeRegExp(enteredName)}$`,
      $options: 'i',
    },
  })
    .select('customerName')
    .lean()
    .then(finishLogin)
    .catch(next);
});

app.get('/customer', sessionMiddlewares.customer, (request, response) => {
  response.set('Cache-Control', 'no-store');
  if (request.session.role === 'customer') {
    response.sendFile(customerDashboardPage);
    return;
  }
  response.redirect('/');
});

app.get('/admin', sessionMiddlewares.admin, (request, response) => {
  response.set('Cache-Control', 'no-store');
  if (request.session.role === 'admin') {
    response.sendFile(adminDashboardPage);
    return;
  }
  response.sendFile(path.join(publicDirectory, 'admin-login.html'));
});

app.post('/logout', (request, response, next) => {
  const body = request.body || {};
  const role = body.role;
  if (role !== 'admin' && role !== 'customer') {
    response.redirect('/');
    return;
  }

  sessionMiddlewares[role](request, response, (middlewareError) => {
    if (middlewareError) {
      next(middlewareError);
      return;
    }

    const sessionId = request.sessionID;
    request.session.destroy((error) => {
      if (error) {
        next(error);
        return;
      }

      disconnectAuthenticatedSockets(role, sessionId);
      response.clearCookie(sessionCookieNames[role], {
        path: '/',
        sameSite: 'lax',
        secure: secureCookies,
      });
      response.redirect('/');
    });
  });
});

io.engine.use((request, response, next) => {
  const role = request._query.role;
  if (role !== 'admin' && role !== 'customer') {
    next(new Error('A dashboard role is required.'));
    return;
  }

  sessionMiddlewares[role](request, response, (error) => {
    if (error) {
      next(error);
      return;
    }
    request.sessionRole = role;
    next();
  });
});

io.use((socket, next) => {
  const role = socket.handshake.query.role;
  if (
    (role !== 'admin' && role !== 'customer') ||
    socket.request.sessionRole !== role ||
    socket.request.session.role !== role
  ) {
    next(new Error('A valid dashboard session is required.'));
    return;
  }

  socket.data.sessionRole = role;
  next();
});

io.on('connection', (socket) => {
  socket.on('get-orders', () => {
    withAuthenticatedRole(socket, 'admin', (sessionId) => {
      socket.join('admin-dashboard');
      registerAuthenticatedSocket(socket, 'admin', sessionId);
    });
  });

  socket.on('get-customer-orders', () => {
    withAuthenticatedRole(socket, 'customer', (sessionId, storedSession) => {
      socket.join(getCustomerRoom(storedSession.customerName));
      registerAuthenticatedSocket(socket, 'customer', sessionId);
    });
  });

  socket.on('update-order-status', (request) => {
    withAuthenticatedRole(socket, 'admin', () => {
      updateOrderStatus(socket, request);
    });
  });

  socket.on('disconnect', () => {
    removeAuthenticatedSocket(socket);
  });
});

app.use(errorHandler);

async function startServer() {
  await connectDB();
  await seedSampleOrders();

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(PORT, () => {
      server.removeListener('error', reject);
      console.log(`Order tracker is running at http://localhost:${PORT}`);
      resolve(server);
    });
  });
}

if (require.main === module) {
  startServer().catch((error) => {
    console.error('Could not start the order tracker:', error.message);
    process.exitCode = 1;
  });
}

module.exports = { app, server, io, startServer };
