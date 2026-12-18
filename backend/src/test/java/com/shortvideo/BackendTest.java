package com.shortvideo;

import com.shortvideo.common.*;
import com.shortvideo.dto.*;
import com.shortvideo.entity.*;
import com.shortvideo.mapper.*;
import com.shortvideo.service.impl.*;
import java.util.*;
import javax.sql.DataSource;
import org.apache.ibatis.session.SqlSessionFactory;
import org.junit.jupiter.api.*;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.SpringBootTest;
import org.springframework.test.context.bean.override.mockito.MockitoBean;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.web.servlet.setup.MockMvcBuilders;
import org.springframework.web.context.WebApplicationContext;
import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.*;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.*;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.*;

@SpringBootTest
class BackendTest {
    // 仅供测试使用。无 JDBC 地址、口令或真实数据库。
    @MockitoBean DataSource dataSource;
    @Autowired SqlSessionFactory factory;
    @Autowired WebApplicationContext context;
    MockMvc mvc;

    @BeforeEach void setup() {
        mvc = MockMvcBuilders.webAppContextSetup(context).build();
    }

    @Test void mappedStatements() {
        var config = factory.getConfiguration();
        for (var type : List.of(UserMapper.class, VideoMapper.class, InteractionMapper.class, StatisticsMapper.class)) {
            for (var method : type.getDeclaredMethods()) {
                String key = type.getName() + "." + method.getName();
                assertTrue(config.hasStatement(key), key);
            }
        }
    }

    @Test void dynamicSql() {
        var config = factory.getConfiguration();
        var videos = config.getMappedStatement(VideoMapper.class.getName() + ".find");
        for (String filter : List.of("liked", "saved", "following")) {
            var q = new VideoFilter("海", 3L, 1, "asc", filter);
            String sql = videos.getBoundSql(Map.of("q", q, "me", 3L, "limit", 13, "offset", 0)).getSql();
            assertTrue(sql.contains("v.deleted_at IS NULL") && sql.contains("ASC"));
            assertTrue(sql.contains(filter.equals("following") ? "FROM follows" : "FROM reactions"));
        }
        var history = config.getMappedStatement(StatisticsMapper.class.getName() + ".history");
        var q = new ActivityFilter(3L, null, "PLAY", null, null);
        var sql = history.getBoundSql(Map.of("q", q, "limit", 13, "offset", 0)).getSql();
        assertTrue(sql.contains("FROM events") && sql.contains("a.actor_id=?"));
    }

    @Test void anonymousAndInvalidRequests() throws Exception {
        mvc.perform(get("/api/activities")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/videos/1/like")).andExpect(status().isUnauthorized());
        mvc.perform(post("/api/videos/1/play")).andExpect(status().isBadRequest());
        mvc.perform(get("/api/videos?filter=saved")).andExpect(status().isUnauthorized());
        mvc.perform(get("/api/videos?page=0")).andExpect(status().isBadRequest());
        mvc.perform(post("/api/users/register").contentType("application/json")
                .content("{\"account\":\"a\"}")).andExpect(status().isBadRequest());
    }

    @Test void historyAuthorization() {
        var mapper = mock(StatisticsMapper.class);
        var stats = new StatisticsServiceImpl(mapper, mock(UserMapper.class));
        var actor = new Actor(4, false);
        var other = new ActivityFilter(3L, null, null, null, null);
        assertThrows(BusinessException.class, () -> stats.history(actor, other, 1, 10));
        assertThrows(BusinessException.class, () -> stats.platform(actor));
        verifyNoInteractions(mapper);
        stats.history(actor, new ActivityFilter(null, null, null, null, null), 1, 10);
        verify(mapper).history(new ActivityFilter(4L, null, null, null, null), 0, 11);
        stats.history(new Actor(1, true), other, 1, 10);
        verify(mapper).history(other, 0, 11);
    }

    @Test void repeatedLikeAndCancel() {
        var videos = mock(VideoMapper.class);
        var actions = mock(InteractionMapper.class);
        var service = new InteractionServiceImpl(actions, videos);
        when(videos.lock(1L)).thenReturn(new Video(1,2,1,"demo","","a.mp4",null,null));
        var relation = new Reaction(3,1,"LIKE");
        when(actions.reaction(relation)).thenReturn(null, 1L, 1L);
        service.react(3,1,"LIKE",true);
        service.react(3,1,"LIKE",true);
        service.react(3,1,"LIKE",false);
        verify(actions).add(relation);
        verify(actions).cancel(relation);
        verify(actions).record(new Event(3,1,"LIKE",null));
        verify(actions).record(new Event(3,1,"UNLIKE",null));
    }

    @Test void deletedVideoAndBlankComments() {
        var videos = mock(VideoMapper.class);
        var actions = mock(InteractionMapper.class);
        var service = new InteractionServiceImpl(actions,videos);
        assertThrows(BusinessException.class, () -> service.comment(2,1,new CommentRequest(" 　")));
        assertThrows(BusinessException.class, () -> service.comment(2,1,new CommentRequest("不可发")));
        assertThrows(BusinessException.class, () -> service.react(2,1,"SAVE",true));
        assertThrows(BusinessException.class, () -> service.record(2,1,"PLAY","key"));
        assertThrows(BusinessException.class, () -> service.record(2,1,"SHARE","key"));
        verifyNoInteractions(actions);
    }

    @Test void saltedPasswordsAndDisabledSeed() {
        String password = UUID.randomUUID().toString();
        String hash = Passwords.encode(password);
        assertTrue(Passwords.matches(password, hash));
        assertFalse(Passwords.matches(password + "x", hash));
        assertFalse(Passwords.matches(password, "!disabled"));
        assertNotEquals(hash, Passwords.encode(password));
    }

    @Test void ownerOnly() {
        var videos = mock(VideoMapper.class);
        var service = new VideoServiceImpl(videos, mock(VideoStorage.class));
        when(videos.lock(1L)).thenReturn(new Video(1,2,1,"demo","","a.mp4",null,null));
        assertEquals(403, assertThrows(BusinessException.class, () -> service.remove(3,1)).status);
        assertThrows(BusinessException.class, () -> service.edit(3,1,new VideoRequest("x","")));
        verify(videos, never()).remove(anyLong());
        verify(videos, never()).edit(anyLong(), anyString(), anyString());
        service.remove(2,1);
        verify(videos).remove(1L);
    }

    @Test void followTransitions() {
        var users = mock(UserMapper.class);
        var service = new UserServiceImpl(users);
        assertThrows(BusinessException.class, () -> service.follow(2,2,true));
        when(users.lockUser(2)).thenReturn(2L);
        when(users.activeFollow(3,2)).thenReturn(null, 5L, 5L, null);
        for (boolean on : new boolean[]{true,true,false,true}) service.follow(3,2,on);
        verify(users, times(2)).follow(new Follow(3,2,null,null));
        verify(users).unfollow(5L);
    }

    @Test void eventRetryContract() {
        var videos = mock(VideoMapper.class);
        var actions = mock(InteractionMapper.class);
        var service = new InteractionServiceImpl(actions,videos);
        when(videos.lock(anyLong())).thenReturn(new Video(1,2,1,"x","","x.mp4",null,null));
        for (String kind : List.of("PLAY","SHARE")) {
            var event = new Event(3,1,kind,"key");
            when(actions.recorded(event)).thenReturn(Map.of("id",8L,"videoId",1L));
            when(actions.recorded(new Event(3,2,kind,"key"))).thenReturn(Map.of("id",8L,"videoId",1L));
            for (int i=0;i<2;i++) assertEquals(8L,service.record(3,1,kind,"key").get("id"));
            assertEquals(409,assertThrows(BusinessException.class,() -> service.record(3,2,kind,"key")).status);
            assertThrows(BusinessException.class,() -> service.record(3,1,kind," "));
        }
    }

    @Test void uploadRollback(@org.junit.jupiter.api.io.TempDir java.nio.file.Path dir) throws Exception {
        var storage = new VideoStorage(dir.toString());
        var file = new org.springframework.mock.web.MockMultipartFile("file","test.mp4","video/mp4",
                "0000ftypisom".getBytes(java.nio.charset.StandardCharsets.US_ASCII));
        org.springframework.transaction.support.TransactionSynchronizationManager.initSynchronization();
        try {
            String name = storage.save(file);
            assertTrue(storage.load(name).exists());
            for (var callback : org.springframework.transaction.support.TransactionSynchronizationManager.getSynchronizations())
                callback.afterCompletion(org.springframework.transaction.support.TransactionSynchronization.STATUS_ROLLED_BACK);
            assertFalse(java.nio.file.Files.exists(dir.resolve(name)));
            assertThrows(BusinessException.class, () -> storage.load("../x.mp4"));
        } finally {
            org.springframework.transaction.support.TransactionSynchronizationManager.clearSynchronization();
        }
    }

    @Test void sessionAndLogout() throws Exception {
        var session = new org.springframework.mock.web.MockHttpSession();
        session.setAttribute("actor",new Actor(2,false));
        mvc.perform(get("/api/users/me").session(session)).andExpect(status().isOk())
                .andExpect(jsonPath("$.data.id").value(2));
        mvc.perform(get("/api/activities?userId=4").session(session)).andExpect(status().isForbidden());
        mvc.perform(get("/api/statistics/platform").session(session)).andExpect(status().isForbidden());
        mvc.perform(post("/api/users/logout").session(session)).andExpect(status().isOk());
        assertTrue(session.isInvalid());
    }
}
